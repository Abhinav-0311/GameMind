import io
import uuid
import logging
import threading
import hashlib
import math
import re
from sqlalchemy.orm import Session
from pypdf import PdfReader
import chromadb
from app.config import settings
from app.design_agent.contracts import SECTION_RETRIEVAL_FOCUS
from app.models.document import Document, DocumentChunk

logger = logging.getLogger(__name__)


class DuplicateDocumentError(ValueError):
    """Raised when a project already contains the same extracted source text."""

    def __init__(self, document: Document):
        self.document = document
        super().__init__(f'An identical source is already indexed as "{document.title}".')


class RAGService:
    _chroma_client = None
    _collection = None
    _init_lock = threading.Lock()

    def __init__(self):
        self.chroma_client = None
        self.collection = None
        # This collection deliberately uses GameMind's offline lexical embedding.
        # A new name prevents mixing it with vectors previously created by Chroma's
        # downloadable default embedding model.
        self.collection_name = "lore_chunks_local_lexical_v1"
        self._init_chroma()

    def _init_chroma(self):
        """Initialize ChromaDB client and retrieve/create the local lore collection with Cosine distance."""
        if RAGService._chroma_client is not None and RAGService._collection is not None:
            self.chroma_client = RAGService._chroma_client
            self.collection = RAGService._collection
            return

        with RAGService._init_lock:
            if RAGService._chroma_client is not None and RAGService._collection is not None:
                self.chroma_client = RAGService._chroma_client
                self.collection = RAGService._collection
                return

            try:
                chroma_client = chromadb.HttpClient(
                    host=settings.CHROMA_HOST,
                    port=settings.CHROMA_PORT
                )
                collection = chroma_client.get_or_create_collection(
                    name=self.collection_name,
                    metadata={"hnsw:space": "cosine"}
                )
                logger.info(f"Successfully connected to ChromaDB server. Collection: {self.collection_name}")
            except Exception as e:
                logger.error(f"Failed to connect to ChromaDB server: {e}. Attempting local persistent client...")
                try:
                    # Fallback for local dev/testing outside Docker
                    chroma_client = chromadb.PersistentClient(path="./chroma_db_local")
                    collection = chroma_client.get_or_create_collection(
                        name=self.collection_name,
                        metadata={"hnsw:space": "cosine"}
                    )
                    logger.info(f"ChromaDB local persistent fallback initialized. Collection: {self.collection_name}")
                except Exception as le:
                    logger.critical(f"ChromaDB completely unavailable: {le}")
                    return

            RAGService._chroma_client = chroma_client
            RAGService._collection = collection
            self.chroma_client = chroma_client
            self.collection = collection

    def _query_collection_individually(
        self,
        query_texts: list[str],
        n_results: int,
        where: dict,
    ) -> dict:
        """Keep evidence available when Chroma fails only multi-query HNSW calls."""
        aggregated = {key: [] for key in ("ids", "distances", "documents", "metadatas")}
        for query_text in query_texts:
            for candidate_limit in range(n_results, 0, -1):
                try:
                    result = self.collection.query(
                        query_texts=[query_text],
                        n_results=candidate_limit,
                        where=where,
                        **self._vector_arguments([query_text], "query_embeddings"),
                    )
                    for key in aggregated:
                        rows = result.get(key) or [[]]
                        aggregated[key].append(rows[0] if rows else [])
                    break
                except Exception as error:
                    if "contigious 2d array" not in str(error).lower():
                        raise
                    if candidate_limit == 1:
                        logger.warning(
                            "Chroma HNSW could not return evidence for one section query; "
                            "using scoped lexical fallback."
                        )
                        fallback = self._scoped_lexical_fallback(
                            query_text, n_results, where
                        )
                        for key in aggregated:
                            aggregated[key].append(fallback[key])
        return aggregated

    def _scoped_lexical_fallback(
        self,
        query_text: str,
        n_results: int,
        where: dict,
    ) -> dict:
        """Rank scoped stored chunks when Chroma's HNSW query is fragmented.

        The collection already uses this deterministic lexical embedding. This
        fallback therefore preserves the same project/document boundary and
        ranking semantics without returning invented evidence.
        """
        try:
            stored = self.collection.get(
                where=where,
                include=["documents", "metadatas"],
            )
        except Exception as error:
            logger.warning("Scoped lexical fallback could not load chunks: %s", error)
            return {key: [] for key in ("ids", "distances", "documents", "metadatas")}

        ids = stored.get("ids") or []
        documents = stored.get("documents") or []
        metadatas = stored.get("metadatas") or []
        query_vector = self._local_embeddings([query_text])[0]
        ranked = []
        for index, document in enumerate(documents):
            if index >= len(ids) or not isinstance(document, str):
                continue
            document_vector = self._local_embeddings([document])[0]
            similarity = sum(a * b for a, b in zip(query_vector, document_vector))
            ranked.append((similarity, str(ids[index]), document, metadatas[index] if index < len(metadatas) else {}))
        ranked.sort(key=lambda item: item[0], reverse=True)
        selected = ranked[:n_results]
        return {
            "ids": [item[1] for item in selected],
            "distances": [max(0.0, 1.0 - item[0]) for item in selected],
            "documents": [item[2] for item in selected],
            "metadatas": [item[3] for item in selected],
        }

    def _query_collection(self, query_texts: list[str], n_results: int, where: dict) -> dict:
        """Query Chroma with a narrow fallback for its known batch HNSW failure."""
        for candidate_limit in range(n_results, 0, -1):
            try:
                return self.collection.query(
                    query_texts=query_texts,
                    n_results=candidate_limit,
                    where=where,
                    **self._vector_arguments(query_texts, "query_embeddings"),
                )
            except Exception as error:
                is_small_index_error = "contigious 2d array" in str(error).lower()
                if not is_small_index_error:
                    raise
                if candidate_limit == 1:
                    if len(query_texts) > 1:
                        logger.warning(
                            "Chroma HNSW batch query failed; retrying each section independently."
                        )
                        return self._query_collection_individually(
                            query_texts,
                            n_results,
                            where,
                        )
                    logger.warning(
                        "Chroma HNSW index could not return a single live match; "
                        "using scoped lexical fallback."
                    )
                    fallback = self._scoped_lexical_fallback(
                        query_texts[0], n_results, where
                    )
                    return {key: [fallback[key]] for key in fallback}

                logger.warning(
                    "Chroma HNSW index could not return %s matches; retrying with %s.",
                    candidate_limit,
                    candidate_limit - 1,
                )

        return {}


    def extract_text(self, file_bytes: bytes, file_name: str, content_type: str) -> str:
        """Extract plain text from TXT, MD, or PDF files."""
        content_type = content_type.lower()
        if "pdf" in content_type or file_name.endswith(".pdf"):
            try:
                pdf_file = io.BytesIO(file_bytes)
                reader = PdfReader(pdf_file)
                text = ""
                for page in reader.pages:
                    page_text = page.extract_text()
                    if page_text:
                        text += page_text + "\n"
            except Exception as e:
                logger.error(f"Failed to extract text from PDF: {e}")
                raise ValueError(f"Could not parse PDF file: {e}")
            if not text.strip():
                raise ValueError(
                    "No selectable text found in this PDF. For scanned pages, run OCR first, "
                    "then upload a searchable PDF or export the text as TXT or Markdown."
                )
            return text
        else:
            # Assume plain text/markdown
            try:
                return file_bytes.decode("utf-8")
            except UnicodeDecodeError:
                try:
                    return file_bytes.decode("latin-1")
                except Exception as e:
                    logger.error(f"Failed to decode text file: {e}")
                    raise ValueError("Could not decode text file. Ensure it is UTF-8 or Latin-1 encoded.")

    @staticmethod
    def _local_embeddings(texts: list[str], dimensions: int = 384) -> list[list[float]]:
        """Create deterministic, offline lexical vectors for the local demo mode.

        This prevents Chroma from downloading a model during a user's first upload.
        It provides grounded keyword and terminology retrieval at zero cost; a future
        configured provider can replace it when stronger semantic retrieval is needed.
        """
        embeddings: list[list[float]] = []
        for text in texts:
            vector = [0.0] * dimensions
            for token in re.findall(r"[a-z0-9]+", text.lower()):
                digest = hashlib.sha256(token.encode("utf-8")).digest()
                index = int.from_bytes(digest[:4], "big") % dimensions
                vector[index] += 1.0 if digest[4] % 2 == 0 else -1.0

            magnitude = math.sqrt(sum(value * value for value in vector))
            embeddings.append([value / magnitude for value in vector] if magnitude else vector)
        return embeddings

    def _vector_arguments(self, texts: list[str], argument_name: str) -> dict:
        return {argument_name: self._local_embeddings(texts)}

    def chunk_text(self, text: str, chunk_size: int = 1000, chunk_overlap: int = 200) -> list[str]:
        """Split text into overlapping chunks, attempting to break on word/newline boundaries."""
        if not text:
            return []
        
        chunks = []
        start = 0
        text_len = len(text)
        
        while start < text_len:
            end = min(start + chunk_size, text_len)
            
            # Split at whitespace if we're not at the very end
            if end < text_len:
                split_idx = -1
                # Look back up to 100 characters to find a good separator
                for i in range(end, max(end - 100, start), -1):
                    if text[i] in ['\n', ' ']:
                        split_idx = i
                        break
                if split_idx != -1:
                    end = split_idx
            
            chunk_content = text[start:end].strip()
            if chunk_content:
                chunks.append(chunk_content)
            
            # Adjust start for the next iteration (incorporating overlap)
            next_start = end - chunk_overlap
            if next_start <= start:
                # Force forward progress if overlap prevents it
                start = end
            else:
                start = next_start
                
        return chunks

    @staticmethod
    def content_fingerprint(text: str) -> str:
        """Hash normalized extracted text so renamed copies are not indexed twice."""
        normalized_text = "\n".join(line.strip() for line in text.splitlines() if line.strip())
        return hashlib.sha256(normalized_text.encode("utf-8")).hexdigest()

    @staticmethod
    def classify_source_kind(file_name: str, raw_text: str) -> str:
        """Classify only when a filename or heading makes the source role explicit."""
        evidence = f"{file_name}\n{raw_text[:4000]}".lower()
        checks = (
            ("gdd", r"\b(?:gdd|game design document)\b"),
            ("npc_sheet", r"\b(?:npc sheet|npc profiles?|character sheet|character profiles?)\b"),
            ("quest_brief", r"\b(?:quest brief|quest design|quest hooks?|mission design)\b"),
            ("level_brief", r"\b(?:level brief|level design|level layout|environment design)\b"),
            ("technical_brief", r"\b(?:technical brief|technical design|performance requirements?|engine constraints?)\b"),
            ("change_proposal", r"\b(?:change proposal|design proposal|feature proposal)\b"),
            ("lore", r"\b(?:lore|world bible|setting bible|codex)\b"),
        )
        for source_kind, pattern in checks:
            if re.search(pattern, evidence, re.IGNORECASE):
                return source_kind
        return "general"

    def process_document(
        self, 
        db: Session, 
        file_name: str, 
        file_bytes: bytes, 
        content_type: str,
        game_project_id: str = "default_project",
        reject_duplicate: bool = False,
        source_document: Document | None = None,
        source_kind: str | None = None,
    ) -> Document:
        """Processes document: extracts, chunks, writes to DB, embeds, writes to ChromaDB."""
        # 1. Extract plain text
        raw_text = self.extract_text(file_bytes, file_name, content_type)
        if not raw_text.strip():
            raise ValueError("Extracted text content is empty.")

        content_hash = self.content_fingerprint(raw_text)
        if reject_duplicate:
            existing_document = db.query(Document).filter(
                Document.game_project_id == game_project_id,
                Document.content_hash == content_hash,
            ).first()
            if existing_document:
                raise DuplicateDocumentError(existing_document)

        # 2. Chunk text
        text_chunks = self.chunk_text(raw_text)
        if not text_chunks:
            raise ValueError("No chunks could be generated from the document.")

        # 3. Create Document entry in DB
        db_doc = Document(
            title=file_name,
            content_type=content_type,
            source_kind=source_kind or (source_document.source_kind if source_document else self.classify_source_kind(file_name, raw_text)),
            content_hash=content_hash,
            file_path=None, # For this release we don't save files locally, we process bytes in-memory
            game_project_id=game_project_id
        )
        db.add(db_doc)
        db.flush() # Populate the ID

        if source_document:
            source_id = source_document.source_document_id or source_document.id
            latest_revision = db.query(Document.revision_number).filter(
                Document.source_document_id == source_id,
                Document.game_project_id == game_project_id,
            ).order_by(Document.revision_number.desc()).first()
            db_doc.source_document_id = source_id
            db_doc.revision_number = (latest_revision[0] if latest_revision else source_document.revision_number) + 1
        else:
            db_doc.source_document_id = db_doc.id
            db_doc.revision_number = 1

        # 4. Create DocumentChunk entries in DB & prepare lists for Vector DB
        db_chunks = []
        chroma_ids = []
        chroma_texts = []
        chroma_metadatas = []

        for idx, chunk_text in enumerate(text_chunks):
            chunk_id = uuid.uuid4()
            db_chunk = DocumentChunk(
                id=chunk_id,
                document_id=db_doc.id,
                chunk_index=idx,
                content=chunk_text,
                metadata_json={"title": file_name, "chunk_index": idx}
            )
            db_chunks.append(db_chunk)
            db.add(db_chunk)

            # Metadata for ChromaDB
            chroma_ids.append(str(chunk_id))
            chroma_texts.append(chunk_text)
            chroma_metadatas.append({
                "document_id": str(db_doc.id),
                "title": file_name,
                "chunk_index": idx,
                "game_project_id": game_project_id
            })

        # 5. Save in Vector DB using Chroma's local text embedding path.
        if self.collection:
            try:
                self.collection.add(
                    ids=chroma_ids,
                    documents=chroma_texts,
                    metadatas=chroma_metadatas,
                    **self._vector_arguments(chroma_texts, "embeddings"),
                )
            except Exception as e:
                db.rollback()
                logger.error(f"Failed to write to ChromaDB. Transaction rolled back: {e}")
                raise e

        db.commit()
        db.refresh(db_doc)
        return db_doc

    def query_lore(
        self,
        query_text: str,
        limit: int = 5,
        game_project_id: str = "default_project",
        document_ids: list[str] | None = None,
        overfetch: bool = False,
    ) -> list[dict]:
        """Queries the local lexical vector index and returns grounded citations."""
        if not self.collection:
            raise ValueError("ChromaDB vector collection is unavailable.")

        # 1. Query ChromaDB
        try:
            collection_count = self.collection.count()
            n_results = max(limit * 4, limit) if overfetch else limit
            if isinstance(collection_count, (int, float)):
                if collection_count == 0:
                    return []
                n_results = min(limit, int(collection_count))

            where = {"game_project_id": game_project_id}
            if document_ids:
                where = {
                    "$and": [
                        {"game_project_id": game_project_id},
                        {"document_id": {"$in": [str(document_id) for document_id in document_ids]}},
                    ]
                }

            results = self._query_collection([query_text], n_results, where)
        except Exception as e:
            logger.error(f"Failed to query ChromaDB: {e}")
            raise e

        # 2. Format response
        formatted_results = []
        if not results or not results["ids"] or len(results["ids"][0]) == 0:
            return formatted_results

        # Extract items
        ids = results["ids"][0]
        distances = results["distances"][0]
        documents = results["documents"][0]
        metadatas = results["metadatas"][0]

        for i in range(len(ids)):
            distance = distances[i]
            # Since distance space is Cosine:
            # distance ranges from 0.0 (identical) to 2.0.
            # similarity = 1.0 - distance
            similarity = max(0.0, min(1.0, 1.0 - distance))

            # Determine confidence rating
            if similarity >= 0.75:
                confidence = "High"
            elif similarity >= 0.55:
                confidence = "Medium"
            else:
                confidence = "Low"

            formatted_results.append({
                "chunk_id": ids[i],
                "content": documents[i],
                "document_id": metadatas[i].get("document_id"),
                "title": metadatas[i].get("title"),
                "chunk_index": metadatas[i].get("chunk_index"),
                "similarity": round(similarity, 4),
                "confidence": confidence
            })

        return formatted_results if overfetch else formatted_results[:limit]

    def query_lore_sections(
        self,
        section_queries: dict[str, str],
        limit_per_section: int = 3,
        game_project_id: str = "default_project",
        document_ids: list[str] | None = None,
    ) -> list[dict]:
        """Batch planner and section searches without losing section provenance.

        Each section has at most two queries, each bounded by limit_per_section.
        Provider compaction still enforces the final evidence payload budget.
        """
        if not self.collection:
            raise ValueError("ChromaDB vector collection is unavailable.")
        if not section_queries:
            return []

        collection_count = self.collection.count()
        if isinstance(collection_count, (int, float)) and collection_count == 0:
            return []
        n_results = limit_per_section
        if isinstance(collection_count, (int, float)):
            n_results = min(limit_per_section, int(collection_count))

        where: dict = {"game_project_id": game_project_id}
        if document_ids:
            where = {
                "$and": [
                    {"game_project_id": game_project_id},
                    {"document_id": {"$in": [str(document_id) for document_id in document_ids]}},
                ]
            }

        section_names = list(section_queries)
        query_texts = [section_queries[section] for section in section_names]
        # Task wording is not a substitute for searching the source's design sections.
        for section, query in section_queries.items():
            focus = SECTION_RETRIEVAL_FOCUS.get(section)
            if focus and focus != query:
                section_names.append(section)
                query_texts.append(focus)
        try:
            results = self._query_collection(query_texts, n_results, where)
        except Exception as error:
            logger.error(f"Failed to query section evidence from ChromaDB: {error}")
            raise

        aggregated: dict[str, dict] = {}
        result_ids = results.get("ids") or []
        result_distances = results.get("distances") or []
        result_documents = results.get("documents") or []
        result_metadatas = results.get("metadatas") or []
        for query_index, section_name in enumerate(section_names):
            ids = result_ids[query_index] if query_index < len(result_ids) else []
            distances = (
                result_distances[query_index]
                if query_index < len(result_distances)
                else []
            )
            documents = (
                result_documents[query_index]
                if query_index < len(result_documents)
                else []
            )
            metadatas = (
                result_metadatas[query_index]
                if query_index < len(result_metadatas)
                else []
            )
            for item_index, chunk_id in enumerate(ids):
                distance = distances[item_index]
                similarity = max(0.0, min(1.0, 1.0 - distance))
                metadata = metadatas[item_index] or {}
                item = aggregated.setdefault(
                    str(chunk_id),
                    {
                        "chunk_id": str(chunk_id),
                        "content": documents[item_index],
                        "document_id": metadata.get("document_id"),
                        "title": metadata.get("title"),
                        "chunk_index": metadata.get("chunk_index"),
                        "game_project_id": metadata.get("game_project_id", game_project_id),
                        "similarity": round(similarity, 4),
                        "confidence": "Low",
                        "matched_sections": [],
                        "section_similarities": {},
                    },
                )
                item["similarity"] = max(item["similarity"], round(similarity, 4))
                item["section_similarities"][section_name] = max(
                    item["section_similarities"].get(section_name, 0), round(similarity, 4)
                )
                if section_name not in item["matched_sections"]:
                    item["matched_sections"].append(section_name)

        for item in aggregated.values():
            similarity = item["similarity"]
            item["confidence"] = (
                "High" if similarity >= 0.75 else "Medium" if similarity >= 0.55 else "Low"
            )
        return sorted(
            aggregated.values(),
            key=lambda item: (-item["similarity"], item.get("chunk_index") or 0),
        )

    def backfill_local_collection(self, db: Session):
        """
        Read existing DocumentChunk rows from relational DB and add them
        to the local lexical collection if they are not already indexed.
        Uses batching and handles individual chunk indexing failures gracefully.
        """
        if not self.chroma_client:
            logger.warning("Chroma client not initialized. Skipping backfill.")
            return

        try:
            # Always ensure the current local lexical collection is created.
            local_collection = self.chroma_client.get_or_create_collection(
                name=self.collection_name,
                metadata={"hnsw:space": "cosine"}
            )
        except Exception as e:
            logger.error(f"Failed to retrieve or create {self.collection_name}: {e}")
            return

        from app.models.document import DocumentChunk
        # 1. Batch read DocumentChunks from DB to avoid high memory consumption
        chunk_query = db.query(DocumentChunk)
        total_chunks = chunk_query.count()
        if total_chunks == 0:
            logger.info("No DocumentChunks found in SQL database for local backfill.")
            return

        logger.info(f"Starting vector database local backfill check for {total_chunks} chunks...")

        batch_size = 100
        offset = 0
        while offset < total_chunks:
            batch = chunk_query.offset(offset).limit(batch_size).all()
            if not batch:
                break

            # Get list of IDs in this batch
            ids_to_check = [str(chunk.id) for chunk in batch]
            try:
                # Retrieve existing vector records by ID in a single call to avoid duplicates
                existing_res = local_collection.get(ids=ids_to_check, include=[])
                existing_ids = set(existing_res.get("ids", []))
            except Exception as get_err:
                logger.error(f"Error checking existing IDs in local collection: {get_err}")
                existing_ids = set()

            # Filter out chunks that already exist in Chroma
            missing_chunks = [c for c in batch if str(c.id) not in existing_ids]

            if missing_chunks:
                logger.info(f"Backfilling {len(missing_chunks)} chunks to {self.collection_name} (batch offset {offset})...")
                # Add chunks one-by-one or in a sub-batch, handling individual failures gracefully so we do not crash startup
                for chunk in missing_chunks:
                    try:
                        # Fetch associated document title/project
                        doc_title = chunk.document.title if chunk.document else "Untitled"
                        doc_project = chunk.document.game_project_id if chunk.document else "default_project"
                        
                        local_collection.add(
                            ids=[str(chunk.id)],
                            documents=[chunk.content],
                            metadatas=[{
                                "document_id": str(chunk.document_id),
                                "title": doc_title,
                                "chunk_index": chunk.chunk_index,
                                "game_project_id": doc_project
                            }],
                            **self._vector_arguments([chunk.content], "embeddings"),
                        )
                    except Exception as add_err:
                        logger.error(f"Failed to index individual chunk {chunk.id} in lore_chunks_local: {add_err}")

            offset += batch_size

        logger.info("Vector database local backfill check completed.")
