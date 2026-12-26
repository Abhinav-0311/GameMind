# Reclaim the Ash Pass border post

**Frostpeak · Quest 1 · Handoff prototype from the real R8 export.** Design only. Nothing here was tested in an engine.

### Build this

**From the [GDD, §6](sample_gdd_frostpeak.md#section-6-quest-hooks):** Clear the guards at the Ash Pass border post and raise the Northern flag. Reward: **100 gold and 250 XP**. The source gives neither a guard count nor a required order.

**R8's proposed behavior:** Track each action separately. With only one complete, the quest stays active. With both complete, it completes. The GDD requires both actions; the two-flag implementation is a proposal, not an engine binding.

### Put this in the scene

**Proposed speaker:** Eldrin, the formal scholar and advisor from [GDD §4](sample_gdd_frostpeak.md#section-4-npc-archetypes). The GDD does not assign him this quest. These are the **actual R8 lines**, quoted verbatim:

| Use | Exported line |
| --- | --- |
| Quest hook; no separate trigger specified for this line | “Eldrin: Clear the guards in the Ash Pass and raise the Northern flag.” |
| Interact while the quest is active and incomplete | “Keep your resolve steady against the Cinder Vanguard in the Ash Pass.” |
| Interact after completion | “The border post is reclaimed. The Resistance grows stronger.” |

**Before wiring:** Decide which encounter and flag events report success, when the greeting is allowed, and whether to adopt R8's proposed defeat/restart behavior. The export describes the greeting as *before quest acceptance* but its eligibility requires an *active* quest. Resolve that conflict before binding it. Controls are not specified by the GDD or by the Windows PC decision.

**Manual check to run:** In two fresh attempts, clear the guards first in one and raise the flag first in the other. After the first action, interact with Eldrin: the quest must still be active and the completion line must not play. After the second, verify the quest completes and a valid interaction can play the completion line. This is a proposed check, not a test result.

---

## Comparison and trace

The [R8 acceptance record](../acceptance/2026-10-30-repeatability-3.md#r8) describes the real correction and export. The original 311-line download remains unchanged at `<QA_DIR>/repeatability-3-20261125-01/R8-brief.md`.

| In the raw export | In the one-page handoff |
| --- | --- |
| Objectives and rewards in Quest hooks; speaker, circumstances and trigger JSON under NPC design | Goal, reward and relevant speech next to each other |
| Proposed state-contract JSON followed by several unexecuted checks | The active/completed rule and one repeatable two-order check; underlying contract stays in the original export |
| “Initial encounter before quest acceptance” paired with `lifecycle: active` | Visible designer decision, not a quietly corrected trigger |
| Keyboard/mouse listed in Runtime preview | Explicitly unsupported by the cited GDD and the frozen Windows PC decision |

**Editorial example — human-written, not model output or an approved line:** “Pathfinder, Ash Pass is not lost while we still stand. Clear the guards at the border post, and let the Northern flag fly there.” Same two actions, but the opening makes it something an advisor might say. This example didn't replace the real line and is not evidence of generation quality.

### Technical receipt

- R8 run: `1df74eb7-9449-47ef-93a5-a0fe74c6cd70`. Approved final: `8fb3e41c-e487-4d2d-87d2-5ad9956912ee` (v3). Verifier verdict: `EQUAL_EXCEPT_DOCUMENTED_METADATA` (only the documented memory flag differed from reviewed v2). Original R8 runtime readiness: `planning_only`.
- Quest source excerpt: `3d154198-34d3-4168-bf5a-b63840d6bf01`. Eldrin source excerpt: `86886922-cd42-4b66-ae52-296ab54eb7f9`. Both frozen in snapshot `3693cd1a-c5bd-4fe1-ae36-3e97b4139fa6`.
- Draft identifiers: `quest_1`, `q1_objective_1_completed` (guards), `q1_objective_2_completed` (flag), `npc_1_progress_2` and `npc_1_completion_3` (Eldrin). They identify design data, not registered runtime events. Quest runtime is null; dependencies are empty.

**Handoff gate:** Give a developer the first page without coaching. Ask them to name what they would build, which line they would keep or rewrite, and what they would ask the designer before wiring. If they need the raw JSON to answer, fix the handoff. If they understand the page but wouldn't use the dialogue, fix the writing. The prototype has not been tested with a developer.
