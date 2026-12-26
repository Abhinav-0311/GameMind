"""Plan from indexed GDD text. Only route headings that match the Markdown grammar."""

from collections import Counter
import math
import re

from app.design_agent.contracts import ResearchPlan, build_section_queries


def local_research_plan(objective: str) -> ResearchPlan:
    query = f"{objective} game design narrative NPC levels gameplay quests runtime"
    return ResearchPlan(objective=objective, retrieval_query=query,
                        section_queries=build_section_queries(objective, query))


def add_objective_routes(evidence: list[dict], chunks: list, project_id: str, document_id: str,
                         objective: str) -> int:
    """Supplement generic vector hits with rare exact matches from the selected GDD.

    Only indexed passages become evidence. Scores rank candidates locally, never
    replace vector confidence or certify a character, action or reward.
    """
    if not evidence or not 0 < len(chunks) <= MAX_HEADING_ROUTING_CHUNKS:
        return 0
    if any(str(c.document_id) != document_id for c in chunks) or any(
        e.get("game_project_id") != project_id or e.get("document_id") != document_id for e in evidence
    ):
        return 0

    def tokens(text):
        return re.findall(r"[^\W_]{3,}", text.casefold())

    terms = set(tokens(objective))
    words = [terms.intersection(tokens(c.content)) for c in chunks]
    frequency = Counter(term for row in words for term in row)
    weights = {t: math.log((len(chunks) + 1) / (count + 1)) for t, count in frequency.items()}
    by_id = {e["chunk_id"]: e for e in evidence}
    added = 0
    names = {w.casefold() for w in re.findall(r"[^\W_]{3,}", objective) if w[0].isupper()}
    for sections, focus in (
        (("npc_archetypes",), names or terms),
        (("quest_hooks", "gameplay_systems"), terms),
    ):
        ranked = []
        for i, row in enumerate(words):
            matched = focus.intersection(row)
            if not matched:
                continue
            score = sum(weights[t] for t in sorted(matched))
            if score > 0:
                ranked.append((-score, i))
        for _, index in sorted(ranked)[:2]:
            chunk = chunks[index]
            key = str(chunk.id)
            item = by_id.get(key)
            if item is None:
                item = {"chunk_id": key, "document_id": document_id, "game_project_id": project_id,
                        "title": evidence[0]["title"], "chunk_index": chunk.chunk_index,
                        "content": chunk.content, "similarity": 0.0, "confidence": "Low",
                        "matched_sections": [], "section_similarities": {}}
                by_id[key] = item
                evidence.append(item)
            if item["content"] == chunk.content and item["chunk_index"] == chunk.chunk_index:
                for section in sections:
                    if section not in item["matched_sections"]:
                        item["matched_sections"].append(section)
                        added += 1
    return added


MAX_HEADING_ROUTING_CHUNKS = 256
_HEADING_ROUTES = {
    "narrative summary": "narrative_direction",
    "narrative direction & lore": "narrative_direction",
    "main characters": "npc_archetypes",
    "npc archetypes": "npc_archetypes",
}
_HEADING = re.compile(r"^ {0,3}(#{1,6})[ \t]+(.+?)\s*$")
_NUMBER = re.compile(r"^(?:section\s+)?\d+[.:]\s*", re.I)


def add_heading_routes(evidence: list[dict], chunks: list, project_id: str, document_id: str) -> int:
    """Add routes only to unchanged, retrieved chunks with an intact source line."""
    if not 0 < len(chunks) <= MAX_HEADING_ROUTING_CHUNKS:
        return 0
    if any(chunk.chunk_index != i or str(chunk.document_id) != document_id for i, chunk in enumerate(chunks)):
        return 0
    source = chunks[0].content
    spans = {str(chunks[0].id): (0, len(source), chunks[0])}
    for chunk in chunks[1:]:
        # Current ingestion overlaps by 200 characters, then strips boundary whitespace.
        # Never infer heading ownership across an absent or ambiguous overlap.
        overlaps = [n for n in range(160, min(200, len(source), len(chunk.content)) + 1)
                    if source.endswith(chunk.content[:n])]
        if len(overlaps) != 1:
            return 0
        n = overlaps[0]
        start = len(source) - n
        source += chunk.content[n:]
        spans[str(chunk.id)] = (start, len(source), chunk)

    # Abstain instead of interpreting headings inside code on unsupported layouts.
    if re.search(r"(?m)^ {0,3}(?:\x60{3,}|~{3,})", source):
        return 0
    lines: list[tuple[int, int, str]] = []
    owner_level, route, offset = 0, None, 0
    for raw in source.splitlines(keepends=True):
        line = raw.rstrip()
        heading = _HEADING.fullmatch(line)
        if heading:
            level = len(heading[1])
            name = _NUMBER.sub("", heading[2].rstrip("#").strip()).casefold()
            if name in _HEADING_ROUTES or level <= owner_level:
                owner_level, route = level, _HEADING_ROUTES.get(name)
        elif route and len(line.strip()) >= 55:
            lines.append((offset, offset + len(line), route))
        offset += len(raw)

    added = 0
    for item in evidence:
        if item.get("game_project_id") != project_id or item.get("document_id") != document_id:
            continue
        span = spans.get(str(item.get("chunk_id")))
        if not span:
            continue
        start, end, chunk = span
        if item.get("content") != chunk.content or item.get("chunk_index") != chunk.chunk_index:
            continue
        tags = list(item.get("matched_sections") or [])
        original_count = len(tags)
        for first, last, section in lines:
            if start <= first and last <= end and section not in tags:
                tags.append(section)
        if len(tags) != original_count:
            item["matched_sections"] = tags
            added += len(tags) - original_count
    return added
