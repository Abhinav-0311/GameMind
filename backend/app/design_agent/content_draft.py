"""Model-authored content assembled into the unchanged reviewable contract."""
import copy
import re
from typing import Annotated, Any, Literal, Union, get_args, get_origin

from pydantic import BaseModel, ConfigDict, Field, create_model, model_validator
from pydantic.json_schema import SkipJsonSchema

from app.design_agent.contracts import (
    BlueprintSection, BlueprintSectionRevision, GeneratedNPCDesignCandidate, GovernedBlueprintContent,
    GeneratedGovernedBlueprintContent, QuestDesignCandidate, QuestEventAction,
    artifact_content_paths, grounded_response_model,
)

_SERVER_OWNED_QUEST_FIELDS = ("runtime", "dependencies")


class DraftObjective(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    objective: str = Field(min_length=1, max_length=1000)
    completion_action: QuestEventAction


def _dialogue_schema(schema: dict) -> None:
    # Native guided decoding needs self-contained branches, not required-only fields.
    schema["anyOf"] = [
        {"properties": {**schema["properties"], "stage": {"enum": stages}, "quest_index": index},
         "required": schema["required"], "additionalProperties": False}
        for stages, index in (
            (["greeting", "other"], {"type": "null"}),
            (["offer", "greeting", "progress", "completion", "failed", "other"], {"type": "integer", "enum": [0, 1]}),
        )
    ]


class DraftDialogue(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, json_schema_extra=_dialogue_schema)
    stage: Literal["offer", "greeting", "progress", "completion", "failed", "other"]
    quest_index: int | None = Field(ge=0, le=1, strict=True)
    situation: str = Field(min_length=1, max_length=500)
    text: str = Field(min_length=1, max_length=1000)
    repeat_policy: str = Field(min_length=1, max_length=500)


class DraftNPC(GeneratedNPCDesignCandidate):
    dialogue_triggers: list[DraftDialogue] = Field(min_length=1, max_length=3)


class DraftNPCContent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    npcs: list[DraftNPC] = Field(max_length=2)


class DraftNPCSection(BlueprintSection):
    content: DraftNPCContent


class SourceDialogue(DraftDialogue):
    """Gemini selects a frozen quest reference. The server owns array positions."""
    model_config = ConfigDict(json_schema_extra=None)
    quest_ref: str | None = Field(exclude=True)
    quest_index: SkipJsonSchema[int | None] = None

    @model_validator(mode="before")
    @classmethod
    def reject_position(cls, value):
        if isinstance(value, dict) and "quest_index" in value:
            raise ValueError("Use quest_ref for source-linked dialogue.")
        return value


def source_linked_draft(refs: tuple[str, ...]) -> type[BaseModel]:
    line = create_model("SourceLinkedDialogue", __base__=SourceDialogue,
                        quest_ref=(Literal[refs] | None, Field(exclude=True)))
    npc = create_model("SourceLinkedNPC", __base__=DraftNPC,
                       dialogue_triggers=(list[line], Field(min_length=1, max_length=3)))
    content = create_model("SourceLinkedNPCs", __base__=DraftNPCContent,
                           npcs=(list[npc], Field(max_length=2)))
    section = create_model("SourceLinkedNPCSection", __base__=DraftNPCSection, content=(content, ...))
    return create_model("SourceLinkedDraft", __base__=ContentBlueprintDraft, npc_archetypes=(section, ...))


class DraftQuest(QuestDesignCandidate):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    id: SkipJsonSchema[None] = None
    state_contract: SkipJsonSchema[None] = None
    runtime: SkipJsonSchema[None] = Field(default=None, exclude=True)
    dependencies: SkipJsonSchema[list[str]] = Field(default_factory=list, max_length=0, exclude=True)
    reward: str | None = Field(..., min_length=1, max_length=1000)
    objectives: list[DraftObjective] = Field(min_length=1, max_length=4)
    failure_states: list[QuestEventAction] = Field(default_factory=list)
    restart_action: QuestEventAction | None = None

    @model_validator(mode="before")
    @classmethod
    def omit_server_owned_fields(cls, data):
        if isinstance(data, dict):
            for field in _SERVER_OWNED_QUEST_FIELDS:
                if field in data:
                    raise ValueError(f"Quest {field} is server-owned; omit it.")
        return data


class DraftQuestContent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quests: list[DraftQuest] = Field(max_length=2)


class DraftQuestSection(BlueprintSection):
    content: DraftQuestContent


class DraftLevel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1)
    focus: str = Field(min_length=1)


class DraftSystem(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1)
    description: str = Field(min_length=1)


def _design_section(name: str, **fields):
    # Closed, required content fields let native decoding produce useful design data, not arbitrary empty objects.
    content = create_model(name + "Content", __config__=ConfigDict(extra="forbid", str_strip_whitespace=True), **fields)
    return create_model(name + "Section", __base__=BlueprintSection, content=(content, ...))


SummaryDraftSection = _design_section("DraftSummary", description=(str | None, Field(..., min_length=1)))
NarrativeDraftSection = _design_section("DraftNarrative", lore_background=(str | None, Field(..., min_length=1)), themes=(list[str], ...))
ArtDraftSection = _design_section("DraftArt", visual_theme=(str | None, Field(..., min_length=1)), visual_notes=(list[str], ...))
MemoryDraftSection = _design_section("DraftMemory", rules=(list[str], ...))
LevelsDraftSection = _design_section("DraftLevels", levels=(list[DraftLevel], ...))
SystemsDraftSection = _design_section("DraftSystems", systems=(list[DraftSystem], ...))


class ContentBlueprintDraft(GovernedBlueprintContent):
    summary: SummaryDraftSection
    narrative_direction: NarrativeDraftSection
    art_style_direction: ArtDraftSection
    npc_memory_design: MemoryDraftSection
    level_design_suggestions: LevelsDraftSection
    gameplay_systems: SystemsDraftSection
    npc_archetypes: DraftNPCSection
    quest_hooks: DraftQuestSection

    @model_validator(mode="after")
    def dialogue_quest_references(self):
        quests = self.quest_hooks.content.quests
        positions = {q.source_quest_ref: i for i, q in enumerate(quests) if hasattr(q, "source_quest_ref")}
        for npc in self.npc_archetypes.content.npcs:
            for line in npc.dialogue_triggers:
                if isinstance(line, SourceDialogue) and line.quest_ref is not None:
                    if line.quest_ref not in positions:
                        raise ValueError("Dialogue references a source quest absent from this draft.")
                    line.quest_index = positions[line.quest_ref]
                if line.quest_index is None:
                    if line.stage in {"offer", "progress", "completion", "failed"}:
                        raise ValueError("Quest dialogue needs an existing quest_index.")
                elif line.quest_index >= len(quests):
                    raise ValueError("Dialogue quest_index does not identify a returned quest.")
                elif line.stage == "failed" and not quests[line.quest_index].failure_states:
                    raise ValueError("Failed dialogue needs a declared failure condition.")
        return self


class RevisionDialogue(DraftDialogue):
    trigger: str | None = Field(..., min_length=1)


class RevisionNPC(DraftNPC):
    dialogue_triggers: list[RevisionDialogue] = Field(min_length=1, max_length=3)


class RevisionQuest(DraftQuest):
    id: str | None = Field(..., min_length=1)
    failure_states: list[QuestEventAction]
    restart_action: QuestEventAction | None


class ContentBlueprintRevision(BlueprintSectionRevision):
    """Closed content-only response; identities select existing records, never engine bindings."""


class ContentFieldChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    artifact_path: str
    replacement: Any


class ContentFieldRevision(ContentBlueprintRevision):
    changes: list[ContentFieldChange] = Field(min_length=1, max_length=32)


def content_revision_paths(projected: dict) -> list[str]:
    paths = [path for path in artifact_content_paths(projected)
             if path.rsplit("/", 1)[-1] not in {"id", "trigger"}]
    paths.extend(f"/{section}/{field}" for section in projected for field in ("citations", "confidence", "warnings"))
    return paths


def content_field_revision_model(targets: list[str], artifact: dict, *, target_paths: list[str] | None = None) -> type[BaseModel]:
    if not targets or any(target not in ContentBlueprintDraft.model_fields for target in targets):
        raise ValueError("Select valid content revision sections.")
    projected = project_content_revision(artifact, targets)
    paths = content_revision_paths(projected)
    if target_paths is not None:
        from app.design_agent.field_corrections import validate_target_paths
        paths = validate_target_paths(target_paths, artifact)
        if any(path.split('/')[1] not in targets for path in paths):
            raise ValueError('Correction paths must belong to the selected sections.')
    contract = content_revision_model(targets, artifact).model_validate(projected)
    types = {}
    for path in paths:
        value, annotation = contract, type(contract)
        for part in path.split("/")[1:]:
            part = part.replace("~1", "/").replace("~0", "~")
            if isinstance(value, BaseModel):
                annotation = type(value).model_fields[part].rebuild_annotation()
                value = getattr(value, part)
            else:
                while get_origin(annotation) is Annotated:
                    annotation = get_args(annotation)[0]
                args = get_args(annotation)
                annotation = args[0 if isinstance(value, list) else 1] if args else Any
                value = value[int(part)] if isinstance(value, list) else value[part]
        types.setdefault(annotation, []).append(path)
    # Group paths sharing the declared type; null/empty values never define their type.
    variants = [create_model(f"TypedContentFieldChange{index}", __base__=ContentFieldChange,
                             artifact_path=(Literal[tuple(allowed)], ...), replacement=(annotation, ...))
                for index, (annotation, allowed) in enumerate(types.items())]
    change = Union[tuple(variants)]
    return create_model("ScopedContentFieldRevision", __base__=ContentFieldRevision,
                        changes=(list[change], Field(min_length=1, max_length=len(paths) if target_paths is not None else 32)))


def assemble_content_field_revision(artifact: dict, content: dict, targets: list[str], evidence: list[dict],
                                    *, defer_runtime: bool = False, target_paths: list[str] | None = None) -> dict:
    changes = content_field_revision_model(targets, artifact, target_paths=target_paths).model_validate(content).model_dump()["changes"]
    if target_paths is not None:
        from app.design_agent.field_corrections import expected_correction
        replacements = {change['artifact_path']: change['replacement'] for change in changes}
        if len(replacements) != len(changes) or set(replacements) != set(target_paths):
            raise ValueError('Correct each selected field exactly once.')
        candidate = expected_correction(artifact, replacements, evidence)
        return {target: candidate[target] for target in targets}
    wire, identities = project_content_revision(artifact, targets), copy.deepcopy(artifact)
    seen = []
    for change in changes:
        path = change["artifact_path"]
        if any(path == prior or path.startswith(prior + "/") or prior.startswith(path + "/") for prior in seen):
            raise ValueError("Revision field changes overlap or repeat.")
        seen.append(path)
        parts = [part.replace("~1", "/").replace("~0", "~") for part in path.split("/")[1:]]
        parent = wire
        for part in parts[:-1]:
            parent = parent[int(part)] if isinstance(parent, list) else parent[part]
        parent[int(parts[-1]) if isinstance(parent, list) else parts[-1]] = copy.deepcopy(change["replacement"])
        # A display-text replacement keeps that objective's existing state keys.
        if match := re.fullmatch(r"/quest_hooks/content/quests/(\d+)/objectives/(\d+)/objective", path):
            quest, objective = map(int, match.groups())
            old = identities["quest_hooks"]["content"]["quests"][quest]
            old["objectives"][objective] = change["replacement"]
            old["state_contract"]["objectives"][objective]["objective"] = change["replacement"]
    wire = grounded_response_model(content_revision_model(targets, artifact), evidence,
                                   defer_runtime=defer_runtime).model_validate(wire).model_dump()
    return assemble_content_revision(identities, wire)


def content_revision_model(targets: list[str], artifact: dict) -> type[BaseModel]:
    if not targets or any(target not in ContentBlueprintDraft.model_fields for target in targets):
        raise ValueError("Select valid content revision sections.")
    records = {"npc_archetypes": ("npcs", RevisionNPC), "quest_hooks": ("quests", RevisionQuest)}
    fields = {}
    for target in dict.fromkeys(targets):
        section = ContentBlueprintDraft.model_fields[target].annotation
        if target in records:
            key, record = records[target]
            if key == "npcs":
                new_line = create_model("NewRevisionDialogue", __base__=RevisionDialogue, trigger=(type(None), ...))
                variants = [create_model("NewRevisionNPC", __base__=RevisionNPC,
                    dialogue_triggers=(list[new_line], Field(min_length=1, max_length=3)))]
                for index, npc in enumerate(artifact["npc_archetypes"]["content"]["npcs"]):
                    triggers = tuple(line["trigger"] for line in npc["dialogue_triggers"])
                    selector = Literal[triggers] | None if triggers else type(None)
                    line = create_model(f"ExistingRevisionDialogue{index}", __base__=RevisionDialogue, trigger=(selector, ...))
                    variants.append(create_model(f"ExistingRevisionNPC{index}", __base__=RevisionNPC,
                        name=(Literal[npc["name"]], ...), dialogue_triggers=(list[line], Field(min_length=1, max_length=3))))
                record = Union[tuple(variants)]
            else:
                ids = tuple(quest["id"] for quest in artifact["quest_hooks"]["content"]["quests"])
                selector = Literal[ids] | None if ids else type(None)
                record = create_model("RevisionQuest", __base__=RevisionQuest, id=(selector, ...))
            content = create_model("Revision" + key.title(), __config__=ConfigDict(extra="forbid"),
                                   **{key: (list[record], Field(max_length=2))})
            section = create_model("Revision" + target.title().replace("_", ""), __base__=section, content=(content, ...))
        fields[target] = (section, ...)
    return create_model("ScopedContentRevision", __base__=ContentBlueprintRevision, **fields)


def project_content_revision(artifact: dict, targets: list[str], quest_ids: list[str] | None = None) -> dict:
    """Remove exact generated duplicates, never authored notes or source facts."""
    from app.design_agent.grounding import _add_integration_steps

    containers = {"npc_archetypes": "npcs", "quest_hooks": "quests"}
    records = {section: GovernedBlueprintContent.model_fields[section].annotation.model_validate(
        artifact.get(section, {"content": {key: []}})).model_dump() for section, key in containers.items()}
    generated = copy.deepcopy(records)
    for section, key in containers.items():
        for record in generated[section]["content"][key]:
            record["implementation_notes"] = []
    _add_integration_steps(generated, design_contract_version=2)
    ids = quest_ids if quest_ids is not None else [quest["id"] for quest in records["quest_hooks"]["content"]["quests"]]
    projected = {target: copy.deepcopy(records.get(target, artifact[target])) for target in targets}
    for section, key in containers.items():
        for index, record in enumerate(projected.get(section, {}).get("content", {}).get(key, [])):
            duplicates = generated[section]["content"][key][index]["implementation_notes"]
            record["implementation_notes"] = [note for note in record["implementation_notes"] if note not in duplicates]
            if section == "npc_archetypes":
                record.pop("dialogue_hooks", None)
                record.pop("fresh_dialogue", None)
                record["dialogue_triggers"] = [{
                    **{key: line[key] for key in ("trigger", "situation", "text", "repeat_policy")},
                    "stage": "failed" if line["eligibility"]["lifecycle"] == "failed" else line["eligibility"]["stage"],
                    "quest_index": ids.index(line["eligibility"]["quest_id"]) if line["eligibility"]["quest_id"] is not None else None,
                } for line in record["dialogue_triggers"]]
            else:
                for field in _SERVER_OWNED_QUEST_FIELDS:
                    record.pop(field)
                contract = record.pop("state_contract")
                actions = contract["event_actions"]
                record["objectives"] = [{"objective": item["objective"], "completion_action": actions[item["event"]]}
                                        for item in contract["objectives"]]
                failures = (contract.get("failure") or {}).get("events", [])
                # Historical short labels may already have a readable, saved action.
                record["failure_states"] = [actions[failures[index]] if len(cause.split()) < 2 and index < len(failures)
                                            else cause for index, cause in enumerate(record["failure_states"])]
                record["restart_action"] = actions[contract["restart"]["event"]] if contract["restart"] else None
    return projected


def _unused_key(stem: str, used: set[str]) -> str:
    key, suffix = stem, 2
    while key in used:
        key = f"{stem}_{suffix}"
        suffix += 1
    used.add(key)
    return key


_COLLECTION_ACTIONS = {"mine": "mined", "extract": "extracted", "collect": "collected",
                       "gather": "gathered", "recover": "recovered", "harvest": "harvested"}
_REQUIREMENT_QUALIFIER = re.compile(
    r"\b(?:and|or|then|before|after|without|within|while|using|until|only|each|per|unless|exactly|least|most|by|at|not|never|except|no|if|when|once)\b", re.I,
)


def _preserve_collection_minimum(quest: dict) -> None:
    objective = quest["objective"]
    # A single, unqualified collection total; exact, timed and compound requirements stay in review.
    match = re.fullmatch(r"([a-z]+) (?:at least )?([1-9][0-9]*) ([a-z][a-z -]*)\.?", objective, re.I)
    if not match or match[1].lower() not in _COLLECTION_ACTIONS:
        return
    verb, count, target = match.groups()
    if target.lower().startswith("from ") or _REQUIREMENT_QUALIFIER.search(target):
        return
    short = re.split(r" from ", target, maxsplit=1, flags=re.I)[0]

    def comparison(value: str) -> str:
        return " ".join(re.sub(r"\bthe\b", "", value.lower().rstrip(".")).split())

    verbs = {verb, "Collect", "Gather"} | ({"Mine", "Extract"} if verb.lower() in {"mine", "extract"} else set())
    allowed = {comparison(f"{action} {quantity}{target}") for action in verbs
               for quantity in ("", f"{count} ", f"exactly {count} ", f"at least {count} ")}
    item = quest["objectives"][0]
    # At least one field must carry the cited location when the source specifies one.
    material = re.sub(r"^chunks? of ", "", short, flags=re.I)
    full_material = re.sub(r"^chunks? of ", "", target, flags=re.I)
    objectives = allowed | {comparison(f"{verb} {material}")} | {comparison(f"{action} {full_material}") for action in verbs}
    actions = allowed | {comparison(f"Gather a total of {count} {target}")}
    if comparison(item["objective"]) == comparison(objective):
        actions.update(comparison(f"{action} {count} {short}") for action in verbs)
    if comparison(item["objective"]) not in objectives or comparison(item["completion_action"]) not in actions:
        return
    action = f"Complete when the player has {_COLLECTION_ACTIONS[verb.lower()]} at least {count} {target}."
    if len(action) <= 1000:
        item.update(objective=objective, completion_action=action)


def _split_independent_objectives(quest: dict) -> None:
    # A generic pair requires explicit order independence. Keep the already supported clear/raise construction.
    match = re.fullmatch(r"([^.]+)\. Players must ([a-z -]+?) and ([a-z -]+) in either order\.?",
                         quest["objective"], re.I) or re.fullmatch(
        r"(Reclaim (?:the )?[\w-]+(?: [\w-]+)? border post)\. Players must "
        r"(clear (?:the )?guards) and (raise (?:the )?(?:[\w-]+ )?flag)\.?",
        quest["objective"], re.I,
    )
    if not match:
        return
    goal, first, second = match.groups()
    if first.casefold() == second.casefold() or any(_REQUIREMENT_QUALIFIER.search(action) for action in (first, second)):
        return

    def comparison(value: str) -> str:
        return " ".join(value.rstrip(".").casefold().split())

    pair = comparison(f"{first} and {second}")
    item = quest["objectives"][0]
    if comparison(item["objective"]) not in {comparison(goal), pair} or comparison(item["completion_action"]) != pair:
        return
    actions = [action[0].upper() + action[1:] for action in (first, second)]
    quest["objectives"] = [{"objective": action, "completion_action": action} for action in actions]


def confirmation_only_restart(plan: dict, evidence: list[dict]) -> bool:
    """Recognize one scoped reviewer instruction; abstain if the source or reviewer adds reset rules."""
    reset_terms = re.compile(r"\b(?:restart|reset|retry)\w*\b", re.I)
    if any(reset_terms.search(item.get("content") or "") for item in evidence):
        return False

    def clauses(value: str) -> set[str]:
        return {line.strip().lower().removeprefix("human design direction (not source fact): ")
                for line in re.split(r"[.!?;\n]+", value) if reset_terms.search(line)}

    instructions = clauses(plan.get("objective") or "")
    directives = {line for line in instructions if re.fullmatch(
        r"(?:propose|require|add) (?:one |a )?(?:explicit )?player-confirmed restart for (?:each|every) quest", line)}
    compatible = {"restart only that quest, clearing its own objectives and progress/completion speech history",
                  "never reset greetings on a quest restart",
                  "reset stage speech only on explicit player-confirmed restart"}
    return bool(directives) and not ((instructions | clauses(plan.get("dialogue_policy") or "")) - directives - compatible)


def _single_quest_situation(situation: str, stage: str, quests: list[dict], index: int) -> str:
    if len(quests) != 2 or stage not in {"progress", "completion"}:
        return situation
    pattern = r"Incomplete (.+) objectives" if stage == "progress" else r"(.+) completed"
    match = re.fullmatch(pattern, situation, re.I)
    if not match:
        return situation
    subjects = re.split(r" (?:and|or) ", match[1].lower())
    if len(subjects) != 2:
        return situation
    links = []
    for subject in subjects:
        # Match literal titles or unambiguous title spans, including "mining sky-iron".
        phrase = re.sub(r"^\w+ing\s+", "", subject)
        found = [i for i, quest in enumerate(quests) if re.search(rf"(?<!\w){re.escape(phrase)}(?!\w)", quest["title"].lower())]
        if len(found) != 1:
            return situation
        links.extend(found)
    prefix = "In progress" if stage == "progress" else "Completed"
    label = f"{prefix}: {quests[index]['title']}"
    return label if len(set(links)) == 2 and len(label) <= 500 else situation


def assemble_content_draft(content: dict, *, source_quests: list[dict] | None = None,
                           preserve_quest_log: bool = False, confirmed_restart: bool = False) -> dict:
    """Derive draft state from model selections and unambiguous cited objectives."""
    draft = ContentBlueprintDraft.model_validate(content).model_dump()
    if source_quests:
        for quest in draft["quest_hooks"]["content"]["quests"]:
            if not any(
                fact["objective"] == quest["objective"]
                and set(quest["source_chunk_ids"]).intersection(fact["source_chunk_ids"])
                for fact in source_quests
            ):
                continue
            restart = quest["restart_action"]
            # Remove the observed UI invention only; never reinterpret a reset condition.
            if confirmed_restart or (not preserve_quest_log and restart
                                     and restart.casefold().rstrip(".") == "player confirms restart via quest log prompt"):
                quest["restart_action"] = "Player confirms restart."
            if len(quest["objectives"]) == 1:
                _preserve_collection_minimum(quest)
                _split_independent_objectives(quest)
    _assemble_records(draft)
    return GeneratedGovernedBlueprintContent.model_validate(draft).model_dump()


def assemble_content_revision(artifact: dict, content: dict) -> dict:
    selected = content_revision_model(list(content), artifact).model_validate(content).model_dump()
    _assemble_records(selected, artifact)
    # Validate references against the whole draft, but never normalize an unselected section.
    merged = GovernedBlueprintContent.model_validate({**artifact, **selected}).model_dump()
    return {target: merged[target] for target in selected}


def _assemble_records(draft: dict, previous: dict | None = None) -> None:
    old_quests = (previous or {}).get("quest_hooks", {}).get("content", {}).get("quests", [])
    old_by_id = {quest["id"]: (index, quest) for index, quest in enumerate(old_quests, 1)}
    used_ids, seen_ids = set(old_by_id), set()
    quests = draft.get("quest_hooks", {}).get("content", {}).get("quests", old_quests)
    for position, quest in enumerate(draft.get("quest_hooks", {}).get("content", {}).get("quests", []), 1):
        identity = quest["id"]
        if previous and identity is not None and (identity not in old_by_id or identity in seen_ids):
            raise ValueError("Revision quest identity is foreign or duplicated.")
        if identity is not None:
            seen_ids.add(identity)
        index, old = old_by_id.get(identity, (len(old_quests) + position, {}))
        quest["id"] = identity or _unused_key(f"quest_{index}", used_ids)
        # New quests have no binding or dependencies. For a revision, carry
        # forward only values belonging to the same saved quest ID.
        quest["runtime"] = copy.deepcopy(old.get("runtime"))
        quest["dependencies"] = copy.deepcopy(old.get("dependencies", []))
        old_contract = old.get("state_contract") or {}
        old_objectives = {item["objective"]: item for item in old_contract.get("objectives", [])}
        used = {item["flag"] for item in old_contract.get("objectives", [])} | set(old_contract.get("event_actions", {}))
        used.update(event.removesuffix("_completed") for event in old_contract.get("event_actions", {}))
        objectives = []
        for number, item in enumerate(quest["objectives"], 1):
            old_item = old_objectives.get(item["objective"])
            if old_item is None:
                # Unchanged behavior can identify a reworded objective; never guess by position.
                matches = [candidate for candidate in old_objectives.values()
                           if old_contract.get("event_actions", {}).get(candidate["event"]) == item["completion_action"]
                           and candidate["objective"] not in {entry["objective"] for entry in quest["objectives"]}]
                if len(matches) == 1 and not any(entry["flag"] == matches[0]["flag"] for entry in objectives):
                    old_item = matches[0]
            flag = old_item["flag"] if old_item else _unused_key(f"q{index}_objective_{number}", used)
            objectives.append({"objective": item["objective"], "flag": flag,
                               "event": old_item["event"] if old_item else f"{flag}_completed"})
        actions = {state["event"]: item["completion_action"]
                   for state, item in zip(objectives, quest["objectives"])}
        flags = [item["flag"] for item in objectives]
        old_failures = dict(zip(old.get("failure_states", []), (old_contract.get("failure") or {}).get("events", [])))
        for event in list(old_failures.values()):
            old_failures.setdefault(old_contract["event_actions"][event], event)
        failures = [old_failures[cause] if cause in old_failures else _unused_key(f"q{index}_failure_{number}", used)
                    for number, cause in enumerate(quest["failure_states"], 1)]
        actions.update({event: old_contract["event_actions"][event] if cause in old_failures else cause
                        for event, cause in zip(failures, quest["failure_states"])})
        restart_action = quest.pop("restart_action")
        restart_event = ((old_contract.get("restart") or {}).get("event")
                         or _unused_key(f"q{index}_confirmed_restart", used))
        if restart_action is not None:
            actions[restart_event] = restart_action
        quest["objectives"] = [item["objective"] for item in objectives]
        quest["state_contract"] = {
            "version": "1", "objectives": objectives,
            "completion": {"required_flags": flags, "mode": "all", "reevaluate_on": "each_objective_update", "lifecycle": "completed"},
            "failure": {"events": failures, "lifecycle": "failed"} if failures else None,
            "restart": {"event": restart_event, "lifecycle": "active", "clear_flags": flags} if restart_action is not None else None,
            "event_actions": actions,
        }
        quest["assumptions"] = list(dict.fromkeys([*quest["assumptions"],
            "Server-derived quest keys and state bookkeeping are unverified implementation proposals, not engine bindings or source facts."]))
    if "quest_hooks" in draft and any(
        quest_id not in seen_ids and (quest.get("runtime") is not None or quest.get("dependencies"))
        for quest_id, (_, quest) in old_by_id.items()
    ):
        raise ValueError("Revision must retain quests with saved runtime or dependencies.")
    old_npcs = (previous or {}).get("npc_archetypes", {}).get("content", {}).get("npcs", [])
    old_by_name = {npc["name"]: (index, npc) for index, npc in enumerate(old_npcs, 1)}
    used_triggers = {line["trigger"] for npc in old_npcs for line in npc["dialogue_triggers"]}
    for position, npc in enumerate(draft.get("npc_archetypes", {}).get("content", {}).get("npcs", []), 1):
        npc_index, old = old_by_name.get(npc["name"], (len(old_npcs) + position, {}))
        if previous is not None:
            npc["fresh_dialogue"] = old.get("fresh_dialogue", False)
        old_triggers = {line["trigger"] for line in old.get("dialogue_triggers", [])}
        seen_triggers = set()
        mappings = []
        for number, line in enumerate(npc["dialogue_triggers"], 1):
            stage = line["stage"]
            quest_index = line["quest_index"]
            if quest_index is not None and (quest_index >= len(quests) or (stage == "failed" and not quests[quest_index]["state_contract"]["failure"])):
                raise ValueError("Revision dialogue references an absent quest or failure transition.")
            trigger = line.get("trigger")
            if trigger is not None and (trigger not in old_triggers or trigger in seen_triggers):
                raise ValueError("Revision dialogue identity is foreign or duplicated.")
            trigger = trigger or _unused_key(f"npc_{npc_index}_{stage}_{number}", used_triggers)
            seen_triggers.add(trigger)
            lifecycle = (None if quest_index is None else "completed" if stage == "completion"
                         else "failed" if stage == "failed"
                         else "not_started" if stage == "offer" else "active")
            progress = ("any" if quest_index is None or stage in {"offer", "other"} else
                        "complete" if stage == "completion" else "incomplete")
            situation = line["situation"]
            if previous is None and quest_index is not None:
                situation = _single_quest_situation(situation, stage, quests, quest_index)
            mappings.append({"trigger": trigger,
                "situation": situation, "text": line["text"], "repeat_policy": line["repeat_policy"],
                "eligibility": {"stage": "other" if stage == "failed" else stage,
                    "quest_id": quests[quest_index]["id"] if quest_index is not None else None,
                    "lifecycle": lifecycle, "progress": progress}})
        npc["dialogue_triggers"] = mappings
        npc.pop("dialogue_hooks", None)
        npc["assumptions"] = list(dict.fromkeys([*npc["assumptions"],
            "Server-derived dialogue keys and eligibility are unverified implementation proposals, not engine bindings or source facts."]))
