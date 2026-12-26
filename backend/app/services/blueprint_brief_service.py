import json
import re
from html import escape
from typing import Any, Dict, Iterable
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.design_agent.contracts import DialogueTriggerMapping
from app.models.blueprint import GameBlueprint
from app.models.document import Document, DocumentChunk
from app.services.blueprint_readiness import BlueprintReadinessService
from app.services.design_decision_service import DesignDecisionService
from app.design_agent.grounding import memory_is_unspecified


class BlueprintBriefService:
    """Build a portable, source-grounded Markdown project brief."""

    SECTIONS = (
        ("Game summary", "summary"),
        ("Narrative direction", "narrative_direction"),
        ("Art style direction", "art_style_direction"),
        ("NPC design", "npc_archetypes"),
        ("Memory design", "npc_memory_design"),
        ("Level design", "level_design_suggestions"),
        ("Gameplay systems", "gameplay_systems"),
        ("Quest hooks", "quest_hooks"),
        ("Runtime preview", "unity_runtime_preview"),
    )

    @staticmethod
    def _quest_handoff(content: dict[str, Any], *, gameplay_only: bool = False) -> list[str]:
        quests = content["quest_hooks"].get("content", {}).get("quests") or []
        if not quests:
            return []

        def inline(value: str) -> str:
            return re.sub(r"([\\`*_\[\]~])", r"\\\1", escape(" ".join(value.split()), quote=False))

        quest = quests[0]
        contract = quest.get("state_contract") or {}
        completion = contract.get("completion") or {}
        events = contract.get("event_actions") or {}
        by_flag = {item["flag"]: events.get(item["event"]) for item in contract.get("objectives", [])}
        actions = [by_flag.get(flag) for flag in completion.get("required_flags", [])]
        specified = completion.get("mode") == "all" and bool(actions) and all(actions)

        lines = ["## Quest handoff", "", f"**{inline(quest.get('title') or 'First quest')}**",
                 "First quest from the approved design. This is not an engine binding or a playtest.", "",
                 f"- **Goal:** {inline(quest.get('objective') or 'Not specified.')}",
                 f"- **Reward:** {inline(quest.get('reward') or 'Not specified.')}"]
        if specified:
            lines.append("- **Proposed completion:** All of these actions are required:")
            lines.extend(f"  - {inline(action)}" for action in actions)
        else:
            lines.append("- Completion events are not specified here; see the detailed quest section.")

        if gameplay_only:
            failure = contract.get("failure") or {}
            for event in failure.get("events", []):
                lines.append(f"- **Proposed failure:** {inline(events.get(event) or 'Not specified.')}")
            restart = (contract.get("restart") or {}).get("event")
            if restart:
                lines.append(f"- **Proposed restart:** {inline(events.get(restart) or 'Not specified.')}")
            lines.append("- **Gameplay only.** NPCs, memory and spoken dialogue are outside this design.")
        else:
            lines.extend(["", "### Linked NPC dialogue", ""])
        spoken = []
        quest_id = quest.get("id")
        if quest_id and sum(item.get("id") == quest_id for item in quests) == 1:
            for npc in content["npc_archetypes"].get("content", {}).get("npcs") or []:
                for trigger in npc.get("dialogue_triggers") or []:
                    eligibility = trigger.get("eligibility") or {}
                    if eligibility.get("quest_id") != quest_id or not trigger.get("text"):
                        continue
                    speaker = inline(npc.get("name") or "Speaker not specified")
                    stage = inline("quest offer" if eligibility.get("stage") == "offer" else eligibility.get("stage") or "Stage not specified")
                    situation = inline(trigger.get("situation") or "Situation not specified")
                    state = inline("before quest acceptance" if eligibility.get("lifecycle") == "not_started" else eligibility.get("lifecycle") or "not specified")
                    progress = inline(eligibility.get("progress") or "not specified")
                    test_input = "not specified"
                    saved_test = trigger.get("manual_test")
                    # shortcut: recognize the current saved test template only; other inputs need a typed field.
                    if isinstance(saved_test, str) and ". Action: interact. Expect: " in saved_test:
                        try:
                            if DialogueTriggerMapping.model_validate(trigger).manual_test == saved_test:
                                test_input = "interact"
                        except ValidationError:
                            pass
                    spoken.append(f"- **{speaker} · {stage}:** “{inline(trigger['text'])}”  \n"
                                  f"  {situation} (state: {state}; progress: {progress}).  \n"
                                  f"  Proposed test input: {test_input}.")
        if not gameplay_only:
            lines.extend(spoken or ["- No linked NPC dialogue is recorded for this quest."])

        lines.extend(["", "### Before wiring", "",
                      "- Confirm which game events fire for each action." if gameplay_only else
                      "- Confirm which game events fire, and resolve any disagreement between a line’s situation and its eligibility."])
        if not quest.get("runtime"):
            lines.append("- No quest runtime binding is recorded.")
        if quest.get("dialogue_hooks"):
            lines.append("- Unbound hooks are in the detailed quest section; they are not treated as NPC speech here.")
        if specified and gameplay_only:
            lines.append("- **Proposed manual check (not run):** Start a fresh attempt. Follow the actions in a playable order. Check that completion "
                         "fires once, only after the final required action. Repeat from a fresh start.")
        elif specified:
            step = ("Start an active attempt with no objectives complete. Trigger one objective and check that the quest "
                    "stays active. Trigger the rest and check that it completes. Repeat from a fresh attempt starting "
                    "with each other listed action." if len(actions) > 1 else
                    "Start an active attempt with the objective incomplete. Check that it stays active until the listed "
                    "action, then completes when that action occurs.")
            lines.append(f"- **Proposed manual check (not run):** {step}")
        else:
            lines.append("- Manual check not specified: decide the completion events first.")
        lines.extend(["", "See the detailed design below for other quests, review notes, citations and frozen excerpts.", ""])
        return lines

    @staticmethod
    def _value_lines(content: Dict[str, Any]) -> Iterable[str]:
        for key, value in content.items():
            label = key.replace("_", " ").capitalize()
            if value in (None, "", [], {}):
                continue
            if isinstance(value, list):
                yield f"- **{label}:**"
                for item in value:
                    if isinstance(item, dict):
                        summary_key = next((key for key in ("title", "name", "objective") if item.get(key)), None)
                        summary = item[summary_key] if summary_key else json.dumps(item, ensure_ascii=True)
                        yield f"  - {summary}"
                        if summary_key:
                            contract_fields = {"state_contract", "implementation_notes", "assumptions"} if item.get("state_contract") else set()
                            details = {key: value for key, value in item.items() if key != summary_key and key not in contract_fields}
                            for line in BlueprintBriefService._value_lines(details):
                                yield f"    {line}"
                        if item.get("state_contract"):
                            yield "    - **Quest state contract (design proposal, not runtime bindings):**"
                            yield ""
                            yield "      ```json"
                            for line in json.dumps(item["state_contract"], ensure_ascii=True, indent=2).splitlines():
                                yield f"      {line}"
                            yield "      ```"
                            yield ""
                            for note in item.get("implementation_notes", []):
                                yield f"    - Integration note: {note}"
                            for assumption in item.get("assumptions", []):
                                yield f"    - Review/proposal note: {assumption}"
                    else:
                        yield f"  - {item}"
            elif isinstance(value, dict):
                yield f"- **{label}:** {json.dumps(value, ensure_ascii=True)}"
            else:
                yield f"- **{label}:** {value}"

    @staticmethod
    def _source_lines(blueprint: GameBlueprint, db: Session, game_project_id: str) -> list[str]:
        source_ids = blueprint.source_document_ids or ([] if not blueprint.document_id else [str(blueprint.document_id)])
        if not source_ids:
            return ["- No source document is attached to this blueprint."]
        documents = db.query(Document).filter(
            Document.id.in_([UUID(str(source_id)) for source_id in source_ids]),
            Document.game_project_id == game_project_id,
        ).all()
        by_id = {str(document.id): document for document in documents}
        return [
            f"- {by_id[source_id].title} (revision {by_id[source_id].revision_number}, {by_id[source_id].source_kind})"
            for source_id in source_ids
            if source_id in by_id
        ] or ["- Source records are unavailable."]

    def build(self, db: Session, blueprint: GameBlueprint, game_project_id: str,
              *, frozen_context: dict[str, Any] | None = None) -> str:
        citation_ids = set()
        sections = []
        gameplay_only = (frozen_context or {}).get("gameplay_only") is True
        for label, field in self.SECTIONS:
            if gameplay_only and field in {"npc_archetypes", "npc_memory_design"}:
                continue
            section = (frozen_context["content"][field] if frozen_context is not None else getattr(blueprint, field)) or {}
            content = section.get("content", {}) if isinstance(section, dict) else {}
            citations = section.get("citations", []) if isinstance(section, dict) else []
            citation_ids.update(str(citation) for citation in citations)
            sections.append((label, content, [str(citation) for citation in citations], section.get("warnings", []) if isinstance(section, dict) else []))

        if frozen_context is not None:
            citations = {str(item["chunk_id"]): f"{item['title']} (frozen excerpt {item['chunk_id']})"
                         for item in frozen_context["evidence"]}
            source_lines = list(dict.fromkeys(
                f"- {item['title']} (frozen source {item.get('document_id', 'not recorded')})"
                for item in frozen_context["evidence"])) or ["- No source excerpts were frozen for this run."]
            decision_coverage = {"items": [{"title": item["title"], "decision": item["decision"],
                                           "evidence_status": "frozen_resolved"}
                                          for item in frozen_context["decisions"]]}
        else:
            parsed_citation_ids = [UUID(citation) for citation in citation_ids]
            citation_rows = db.query(DocumentChunk, Document).join(
                Document, DocumentChunk.document_id == Document.id
            ).filter(
                DocumentChunk.id.in_(parsed_citation_ids),
                Document.game_project_id == game_project_id,
            ).all() if parsed_citation_ids else []
            citations = {
                str(chunk.id): f"{document.title} (revision {document.revision_number}, chunk {chunk.chunk_index + 1})"
                for chunk, document in citation_rows
            }
            source_lines = self._source_lines(blueprint, db, game_project_id)
            decision_coverage = (
                DesignDecisionService().coverage(db, blueprint.document_id, game_project_id)
                if blueprint.document_id else {"items": []}
            )
        readiness = BlueprintReadinessService().assess(blueprint)
        memory = frozen_context["content"]["npc_memory_design"] if frozen_context is not None else blueprint.npc_memory_design

        lines = [
            f"# {blueprint.title}",
            "",
            *(self._quest_handoff(frozen_context["content"], gameplay_only=gameplay_only) if frozen_context is not None else []),
            "## Blueprint status",
            f"- Status: {blueprint.status}",
            f"- Current runtime readiness: {readiness['status']}" if frozen_context is not None else f"- Runtime readiness: {readiness['status']}",
            f"- GameMind project: {game_project_id}",
            *([f"- Run: {frozen_context['run_id']}",
               f"- Approved artifact: {frozen_context['artifact_id']} (version {frozen_context['artifact_version']})",
               f"- Frozen evidence snapshot: {frozen_context['snapshot_id']}"] if frozen_context is not None else []),
            "",
            "## Sources",
            *source_lines,
            "",
            "## Design decisions",
        ]

        if decision_coverage["items"]:
            for item in decision_coverage["items"]:
                lines.append(f"- **{item['title']}**: {item['evidence_status'].replace('_', ' ')}")
                if item["decision"]:
                    lines.append(f"  - Decision: {item['decision']}")
        else:
            lines.append("- No resolved design decisions are recorded for this run." if frozen_context is not None
                         else "- No tracked design decisions for this source lineage.")

        for label, content, section_citations, warnings in sections:
            lines.extend(["", f"## {label}"])
            if (label == "Memory design" and (memory or {}).get("memory_unspecified") is True
                    and memory_is_unspecified({"npc_memory_design": memory}, {"allow_unspecified_memory": True})):
                lines.append("- **Unspecified—not assessed.** This design does not define NPC memory; this is not proof of source absence.")
            value_lines = list(self._value_lines(content))
            lines.extend(value_lines or ["- No explicit source detail was extracted."])
            if warnings:
                lines.append("- **Review notes:** " + "; ".join(warnings))
            if section_citations:
                lines.append("- **Evidence:** " + "; ".join(citations[citation] for citation in section_citations if citation in citations))

        if frozen_context is not None:
            lines.extend(["", "## Frozen evidence"])
            for item in frozen_context["evidence"]:
                lines.extend(["", f"### {citations[str(item['chunk_id'])]}", ""])
                lines.extend("> " + line for line in item["content"].splitlines())
        return "\n".join(lines).strip() + "\n"
