import copy
import json
from pathlib import Path

from app.models.blueprint import GameBlueprint
from app.services.blueprint_brief_service import BlueprintBriefService


def frozen_brief():
    saved = json.loads((Path(__file__).parent / "tests/fixtures/frostpeak_b4c_reviewed.json").read_text(encoding="utf-8"))
    blueprint = GameBlueprint(title="Frostpeak", status="approved", **saved["content"])
    context = {"content": saved["content"], "evidence": saved["evidence"], "decisions": [],
               "run_id": "run", "artifact_id": "final", "artifact_version": 3, "snapshot_id": "snapshot"}
    return blueprint, context


def test_governed_brief_leads_with_one_quest_and_preserves_the_detail():
    blueprint, context = frozen_brief()
    before = copy.deepcopy(context)
    output = BlueprintBriefService().build(None, blueprint, "test", frozen_context=context)
    lead, appendix = output.split("## Blueprint status", 1)

    assert "## Quest handoff" in lead
    assert "Players must clear guards and raise the Northern flag." in lead
    assert "100 gold and 250 XP." in lead
    assert "Defeat all assigned guard entities within the designated post zone." in lead
    assert "Interact with the flag pole to successfully hoist the Northern flag." in lead
    assert "Eldrin" in lead and "active" in lead and "incomplete" in lead
    assert "Let ancient wisdom guide your path through the Ash Pass." in lead
    assert lead.count("Proposed test input: interact.") == 3
    assert "Proposed manual check" in lead and "one objective" in lead
    assert "fresh attempt starting with each other listed action" in lead
    assert "Quest Hook 2" not in lead and "Kaelen" not in lead and "```json" not in lead
    assert "Approved artifact: final (version 3)" in appendix
    assert "Quest Hook 2" in appendix and "Quest state contract" in appendix and "## Frozen evidence" in appendix
    assert context == before


def test_quest_handoff_keeps_missing_values_unknown_and_does_not_promote_hooks_to_speech():
    blueprint, context = frozen_brief()
    quest = context["content"]["quest_hooks"]["content"]["quests"][0]
    quest.update(reward=None, runtime=None, state_contract=None, dialogue_hooks=["Guide waves to the player."])
    context["content"]["npc_archetypes"]["content"]["npcs"] = []
    output = BlueprintBriefService().build(None, blueprint, "test", frozen_context=context)
    lead, appendix = output.split("## Blueprint status", 1)

    assert "Reward:** Not specified." in lead
    assert "No linked NPC dialogue" in lead
    assert "Completion events are not specified" in lead
    assert "Manual check not specified" in lead
    assert "No quest runtime binding is recorded" in lead
    assert "Guide waves to the player." not in lead and "Guide waves to the player." in appendix


def test_quest_handoff_does_not_guess_test_input_when_the_saved_test_is_absent_or_stale():
    blueprint, context = frozen_brief()
    triggers = context["content"]["npc_archetypes"]["content"]["npcs"][0]["dialogue_triggers"]
    triggers[0].pop("manual_test")
    triggers[1]["manual_test"] = triggers[2]["manual_test"]
    lead = BlueprintBriefService().build(None, blueprint, "test", frozen_context=context).split("## Blueprint status", 1)[0]

    assert lead.count("Proposed test input: interact.") == 1
    assert lead.count("Proposed test input: not specified.") == 2
