import json
from pathlib import Path
from types import SimpleNamespace
from uuid import uuid4

import chromadb
import pytest
from chromadb.config import Settings as ChromaSettings

from app.design_agent.gemini_provider import GeminiDesignAgentProvider
from app.services.rag_service import RAGService


DOCS = Path("/docs/demo") if Path("/docs/demo").is_dir() else Path(__file__).resolve().parents[1] / "docs/demo"


class Captured(Exception):
    pass


class CaptureOnly:
    def complete(self, request):
        self.payload = json.loads(request.messages[-1]["content"].split("\nInput: ", 1)[1])
        raise Captured


def source_chunks(text):
    rag = RAGService.__new__(RAGService)
    doc_id = uuid4()
    return [SimpleNamespace(id=uuid4(), document_id=doc_id, chunk_index=i, content=value)
            for i, value in enumerate(rag.chunk_text(text))]


def item(chunk, project="chosen"):
    return {"chunk_id": str(chunk.id), "document_id": str(chunk.document_id),
            "game_project_id": project, "chunk_index": chunk.chunk_index,
            "content": chunk.content, "matched_sections": ["summary"], "similarity": 0.2}


@pytest.mark.parametrize("file, targets", [
    ("sample_gdd_frostpeak.md", [
        ("summary", "immersive tactical role-playing game"),
        ("npc_archetypes", "formal, slow manner"), ("npc_archetypes", "pragmatic, cautious warrior"),
        ("quest_hooks", "clear guards and raise the Northern flag"), ("quest_hooks", "100 gold and 250 XP"),
        ("quest_hooks", "Mine 5 chunks of raw sky-iron"), ("quest_hooks", "150 gold and sky-iron gear"),
        ("narrative_direction", "Faction choice holds high consequences"),
    ]),
    ("cyberrakshak_gdd.md", [
        ("npc_archetypes", "Jay is Adi's supervisor at Rakshak Labs"),
        ("npc_archetypes", "PATCH must be funny, helpful, and warning-based"),
        ("level_design_suggestions", "Jay appears supportive and professional"),
        ("narrative_direction", "Adi discovers that Jay has used him to enter real systems"),
        ("level_design_suggestions", "Fake routes, fake login doors, suspicious signs"),
        ("quest_hooks", "Fake routes, fake login doors, suspicious signs"),
        ("level_design_suggestions", "Trojan crates, infected files, and malware enemies"),
        ("quest_hooks", "Trojan crates, infected files, and malware enemies"),
        ("npc_archetypes", "Phase 1 uses fully scripted dialogue triggered by level start"),
    ]),
])
def test_local_planner_keeps_required_evidence_citable(file, targets):
    from app.design_agent.local_planner import add_heading_routes, add_objective_routes, local_research_plan

    chunks = source_chunks((DOCS / file).read_bytes().decode("utf-8"))
    assert len(chunks) == (4 if file.startswith("sample") else 17)
    doc_id = str(chunks[0].document_id)
    rag = RAGService.__new__(RAGService)
    chroma = chromadb.EphemeralClient(ChromaSettings(anonymized_telemetry=False))
    rag.collection = chroma.create_collection("planner_" + uuid4().hex,
        metadata={"hnsw:space": "cosine"}, embedding_function=None)
    texts = [c.content for c in chunks]
    rag.collection.add(ids=[str(c.id) for c in chunks], documents=texts,
        embeddings=rag._local_embeddings(texts), metadatas=[
            {"document_id": doc_id, "game_project_id": "chosen", "title": file,
             "chunk_index": c.chunk_index} for c in chunks])
    objective = ("Draft fresh Eldrin and Kaelen dialogue for the Ash Pass and sky-iron quests."
                 if file.startswith("sample") else
                 "Draft a two-mission handoff for Phishing Office and Malware Warehouse using PATCH and Jay. "
                 "For each character write a brief opening, an in-scene progress reaction or warning, and a completion line. "
                 "PATCH is quick, wry and helpful; Jay is a professional supervisor before the reveal. "
                 "Use a specific fictional object or event from each level rather than a lecture. "
                 "Keep quest hooks distinct from NPC lines. Preserve the scripted/rule-based design. "
                 "Label any proposed mission-completion condition as a proposal; don't invent a reward, unlock, new game mechanic or early reveal.")
    plan = local_research_plan(objective).model_dump()
    evidence = rag.query_lore_sections(plan["section_queries"], limit_per_section=3,
                                      game_project_id="chosen", document_ids=[doc_id])
    add_objective_routes(evidence, chunks, "chosen", doc_id, objective)
    before = [(v["chunk_id"], v["content"]) for v in evidence]
    added = add_heading_routes(evidence, chunks, "chosen", doc_id)
    assert bool(added) == file.startswith("cyber")
    assert [(v["chunk_id"], v["content"]) for v in evidence] == before
    assert add_heading_routes(evidence, chunks, "chosen", doc_id) == 0

    transport = CaptureOnly()
    with pytest.raises(Captured):
        GeminiDesignAgentProvider(llm_provider=transport).generate({
            **plan, "design_contract_version": 2, "fresh_dialogue": True,
            "defer_runtime": True, "allow_unspecified_memory": True,
        }, evidence)
    for route, phrase in targets:
        assert any(route in passage["matched_sections"] and any(
            phrase in part["content"] for part in passage.get("content_segments", [passage]))
            for passage in transport.payload["evidence"]), (route, phrase)


def test_requested_character_and_location_can_be_cited_outside_top_vector_hits():
    from app.design_agent.local_planner import add_objective_routes

    doc = uuid4()
    chunks = [SimpleNamespace(id=uuid4(), document_id=doc, chunk_index=i, content=text)
              for i, text in enumerate(["Dialogue settings", "Mira opens the observatory.", "Visual notes"])]
    evidence = [{**item(chunks[0]), "title": "Draft.pdf"}]
    goal = "Ask Mira to enter the observatory with a proposed telescope."
    assert add_objective_routes(evidence, chunks, "other", str(doc), goal) == 0
    assert add_objective_routes(evidence, chunks, "chosen", str(uuid4()), goal) == 0
    assert add_objective_routes(evidence, chunks, "chosen", str(doc), goal) == 3
    assert len(evidence) == 2 and evidence[1]["content"] == chunks[1].content
    assert set(evidence[1]["matched_sections"]) == {"npc_archetypes", "quest_hooks", "gameplay_systems"}
    assert add_objective_routes(evidence, chunks, "chosen", str(doc), goal) == 0


def test_heading_routes_abstain_on_unknown_heading_fences_and_nonmatching_chunks():
    from app.design_agent.local_planner import add_heading_routes

    text = ("## Main characters\n\n" + "The speaker is a stoic mentor who gives practical advice in battle.\n\n"
            "## Unrecognized heading\n\nThe rival deliberately speaks in a formal and slow manner.")
    chunks = source_chunks(text)
    doc_id = str(chunks[0].document_id)
    good = item(chunks[0])
    outside = item(chunks[0], "elsewhere")
    other_document = {**item(chunks[0]), "document_id": str(uuid4())}
    changed = {**item(chunks[0]), "content": chunks[0].content + " changed"}
    assert add_heading_routes([outside, other_document, changed, good], chunks, "chosen", doc_id) == 1
    assert good["matched_sections"] == ["summary", "npc_archetypes"]
    assert all(v["matched_sections"] == ["summary"] for v in (outside, other_document, changed))

    for source in (
        "## Unrecognized heading\n\nThe mentor's complete and detailed character profile is stated here.",
        "~~~text\n## Main characters\n\nThe mentor's complete and detailed character profile is stated here.\n~~~",
        "## Main characters\n",
    ):
        other = source_chunks(source)
        assert add_heading_routes([item(other[0])], other, "chosen", str(other[0].document_id)) == 0


def test_visible_neighbor_past_same_level_heading_does_not_inherit_npc_route():
    from app.design_agent.local_planner import add_heading_routes

    # The overlap keeps the document verifiable; the retrieved chunk contains only
    # the second section's body and should not inherit the first heading.
    text = ("## Main characters\n\nThe mentor advises the player in a precise and reserved tone.\n\n"
            "## Other notes\n\n" + "\n\n".join(
                f"Paragraph {n} belongs only to the other notes and is intentionally unrelated to character design."
                for n in range(19)))
    chunks = source_chunks(text)
    candidate = item(chunks[-1])
    assert len(chunks) >= 2
    assert add_heading_routes([candidate], chunks, "chosen", str(chunks[0].document_id)) == 0


def test_heading_routes_do_not_guess_across_unverified_chunk_overlap():
    from app.design_agent.local_planner import add_heading_routes

    doc_id = uuid4()
    chunks = [SimpleNamespace(id=uuid4(), document_id=doc_id, chunk_index=i, content=text)
              for i, text in enumerate(("## Main characters\n\nA first paragraph about a designer's character.",
                "An isolated passage does not tell us which source heading was in effect."))]
    evidence = [item(c) for c in chunks]
    assert add_heading_routes(evidence, chunks, "chosen", str(doc_id)) == 0
    assert all(v["matched_sections"] == ["summary"] for v in evidence)
