import copy
import re
from dataclasses import dataclass, field
from typing import Any, Protocol

from app.design_agent.contracts import (
    BLUEPRINT_SECTION_KEYS,
    BlueprintContent,
    CritiqueOutput,
)
from app.design_agent.local_planner import local_research_plan
from app.design_agent.grounding import review_targets, memory_is_unspecified
from app.services.blueprint_service import BlueprintService


@dataclass(frozen=True)
class ProviderUsage:
    input_tokens: int = 0
    output_tokens: int = 0
    cost_usd: float = 0.0
    latency_ms: int = 0


@dataclass(frozen=True)
class ProviderResult:
    content: dict[str, Any]
    model_name: str
    usage: ProviderUsage = field(default_factory=ProviderUsage)
    provider_name: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class _EvidenceChunk:
    id: str
    content: str
    chunk_index: int


class DesignAgentProvider(Protocol):
    name: str

    def configuration(self) -> dict[str, Any]: ...

    def plan(self, objective: str, document_ids: list[str]) -> ProviderResult: ...

    def generate(
        self,
        plan: dict[str, Any],
        evidence: list[dict[str, Any]],
    ) -> ProviderResult: ...

    def critique(
        self,
        artifact: dict[str, Any],
        evidence: list[dict[str, Any]],
        *, review_request: dict[str, Any] | None = None,
    ) -> ProviderResult: ...

    def revise(
        self,
        artifact: dict[str, Any],
        evidence: list[dict[str, Any]],
        rejection_reason: str,
        target_sections: list[str] | None = None,
        *, review_request: dict[str, Any] | None = None, target_paths: list[str] | None = None,
    ) -> ProviderResult: ...


class MockDesignAgentProvider:
    """Deterministic provider used to prove orchestration without paid inference."""

    name = "mock"
    model_name = "gamemind-design-agent-mock-v1"

    def configuration(self) -> dict[str, Any]:
        return {
            "provider": self.name,
            "models": {
                node_name: self.model_name
                for node_name in ("plan", "generate", "critique", "revise")
            },
            "fallback_enabled": False,
        }

    @staticmethod
    def _usage(*values: Any) -> ProviderUsage:
        input_size = sum(len(str(value).split()) for value in values)
        return ProviderUsage(input_tokens=input_size, output_tokens=max(1, input_size // 3))

    def plan(self, objective: str, document_ids: list[str]) -> ProviderResult:
        return ProviderResult(
            content=local_research_plan(objective).model_dump(),
            model_name=self.model_name,
            usage=self._usage(objective, document_ids),
            provider_name=self.name,
        )

    def generate(
        self,
        plan: dict[str, Any],
        evidence: list[dict[str, Any]],
    ) -> ProviderResult:
        blueprint = self._extract_blueprint(evidence)
        if plan.get("gameplay_only") is True:
            for section in (blueprint.npc_archetypes, blueprint.npc_memory_design):
                section.citations = []
                section.confidence = "Low"
                section.warnings = ["Excluded from gameplay-only design."]
            blueprint.npc_archetypes.content.npcs = []
            blueprint.npc_memory_design.content = {"rules": []}
            for quest in blueprint.quest_hooks.content.quests:
                quest.dialogue_hooks = []
        if plan.get("defer_runtime") is True:
            blueprint.unity_runtime_preview.content = {}
            blueprint.unity_runtime_preview.citations = []
            blueprint.unity_runtime_preview.confidence = "Low"
            blueprint.unity_runtime_preview.warnings = ["Runtime integration explicitly deferred for design-only review."]
            for quest in blueprint.quest_hooks.content.quests:
                quest.runtime = None
        return ProviderResult(
            content=blueprint.model_dump(),
            model_name=self.model_name,
            usage=self._usage(plan, evidence),
            provider_name=self.name,
        )

    @staticmethod
    def _extract_blueprint(evidence: list[dict[str, Any]]) -> BlueprintContent:
        documents = {document: index for index, document in enumerate(dict.fromkeys(
            item.get("document_id") for item in evidence))}
        evidence = sorted(evidence, key=lambda item: (
            documents[item.get("document_id")], int(item.get("chunk_index") or 0)))
        chunks = [
            _EvidenceChunk(
                id=str(item["chunk_id"]),
                content=str(item.get("content") or ""),
                chunk_index=int(item.get("chunk_index") or 0),
            )
            for item in evidence
            if item.get("chunk_id") and item.get("content")
        ]
        document_title = next(
            (str(item["title"]) for item in evidence if item.get("title")),
            "GameMind design-agent blueprint",
        )
        game_project_id = next(
            (
                str(item["game_project_id"])
                for item in evidence
                if item.get("game_project_id")
            ),
            "local_project",
        )
        sections = BlueprintService().extract_sections_from_chunks(
            document_title,
            chunks,
            game_project_id,
        )
        for section_name, record_key in (("npc_archetypes", "npcs"), ("quest_hooks", "quests")):
            source_ids = list(sections[section_name].get("citations", []))
            for record in sections[section_name].get("content", {}).get(record_key, []):
                record["source_chunk_ids"] = source_ids[:1]
        runtime_citations = [
            str(item["chunk_id"])
            for item in evidence
            if "unity_runtime_preview" in (item.get("matched_sections") or [])
        ][:5]
        sections["unity_runtime_preview"]["citations"] = runtime_citations
        sections["unity_runtime_preview"]["content"]["generation_mode"] = "mock"
        return BlueprintContent.model_validate(sections)

    def critique(
        self,
        artifact: dict[str, Any],
        evidence: list[dict[str, Any]],
        *, review_request: dict[str, Any] | None = None,
    ) -> ProviderResult:
        findings = []
        for section_name in BLUEPRINT_SECTION_KEYS:
            section = artifact.get(section_name, {})
            if ((review_request or {}).get("gameplay_only") is True
                    and section_name in {"npc_archetypes", "npc_memory_design"}):
                continue  # Scope shape is checked by the shared quality gate.
            if section_name == "npc_memory_design" and memory_is_unspecified(artifact, review_request):
                continue
            if (section_name == "unity_runtime_preview" and (review_request or {}).get("defer_runtime") is True
                    and not section.get("content") and not section.get("citations")):
                continue  # Explicit deferred scope, never model-origin exemption.
            for warning in section.get("warnings", []):
                findings.append(
                    {
                        "severity": "medium",
                        "section": section_name,
                        "issue": warning,
                        "recommendation": "Confirm this section against cited source evidence before approval.",
                    }
                )
            if not section.get("citations"):
                findings.append(
                    {
                        "severity": "high",
                        "section": section_name,
                        "issue": "The section has no supporting citation.",
                        "recommendation": "Add source evidence or explicitly mark the section as a design decision.",
                    }
                )

        critique = CritiqueOutput(
            verdict="needs_revision" if findings else "ready_for_review",
            findings=findings,
            summary=(
                f"Independent mock critique found {len(findings)} review item(s). "
                "Human approval remains authoritative."
            ),
        )
        return ProviderResult(
            content=critique.model_dump(),
            model_name=self.model_name,
            usage=self._usage(artifact, evidence),
            provider_name=self.name,
        )

    def revise(
        self,
        artifact: dict[str, Any],
        evidence: list[dict[str, Any]],
        rejection_reason: str,
        target_sections: list[str] | None = None,
        *, review_request: dict[str, Any] | None = None, target_paths: list[str] | None = None,
    ) -> ProviderResult:
        if target_paths is not None:
            from app.design_agent.field_corrections import validate_target_paths
            from app.design_agent.grounding import NoMaterialRevisionError, OFFLINE_REVISION_UNAVAILABLE
            validate_target_paths(target_paths, artifact)
            raise NoMaterialRevisionError(OFFLINE_REVISION_UNAVAILABLE)
        revised = copy.deepcopy(artifact)
        targets = review_targets(rejection_reason, target_sections)
        target = targets[0]
        extracted = self.generate(review_request or {}, evidence).content
        for selected in targets:
            revised[selected] = extracted[selected]
        if target == "level_design_suggestions":
            level_match = re.search(
                r"\bLevel\s+(\d+)\s*:\s*([^.;]+)",
                rejection_reason,
                re.IGNORECASE,
            )
            evidence_text = "\n".join(
                str(item.get("content") or "") for item in evidence
            )
            if level_match and level_match.group(2).strip().lower() in evidence_text.lower():
                number = int(level_match.group(1))
                title = level_match.group(2).strip()
                levels = revised[target]["content"].setdefault("levels", [])
                replacement = {
                    "number": number,
                    "title": title,
                    "focus": f"Human-directed correction: {rejection_reason}",
                }
                existing_index = next(
                    (
                        index
                        for index, level in enumerate(levels)
                        if int(level.get("number", -1)) == number
                    ),
                    None,
                )
                if existing_index is None:
                    levels.append(replacement)
                    levels.sort(key=lambda level: int(level.get("number", 0)))
                else:
                    levels[existing_index] = replacement
        # Typed NPC/quest content forbids arbitrary bookkeeping fields.
        # Preserve legacy generic-section output without making it a success claim.
        if target not in {"npc_archetypes", "quest_hooks"} and not (
            target == "unity_runtime_preview" and (review_request or {}).get("defer_runtime") is True
        ):
            revised[target]["content"]["review_adjustments"] = [rejection_reason]
        revised[target]["warnings"] = list(
            dict.fromkeys(revised[target].get("warnings", []))
        )
        BlueprintContent.model_validate(revised)
        return ProviderResult(
            content=revised,
            model_name=self.model_name,
            usage=self._usage(artifact, evidence, rejection_reason),
            provider_name=self.name,
            metadata={"revision_targets": targets, "review_directive": rejection_reason},
        )
