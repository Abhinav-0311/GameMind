# Agent Blueprint: sample_gdd_frostpeak.md

## Quest handoff

**Reclaim the Ash Pass border post**
First quest from the approved design. This is not an engine binding or a playtest.

- **Goal:** Reclaim the Ash Pass border post. Players must clear guards and raise the Northern flag.
- **Reward:** 100 gold and 250 XP.
- **Proposed completion:** All of these actions are required:
  - Clear guards
  - Raise the Northern flag

### Linked NPC dialogue

- **Eldrin · greeting:** “Greetings, seeker of old truths; let us secure the Ash Pass border post together.”  
  Initial meeting at the Ash Pass border post (state: active; progress: incomplete).  
  Proposed test input: interact.
- **Eldrin · progress:** “Stay the course, traveler. The North is counting on you at Ash Pass.”  
  Incomplete state for Ash Pass border post (state: active; progress: incomplete).  
  Proposed test input: interact.
- **Eldrin · completion:** “The border post is ours and the banner flies high.”  
  Completion of Ash Pass border post (state: completed; progress: complete).  
  Proposed test input: interact.

### Before wiring

- Confirm which game events fire, and resolve any disagreement between a line’s situation and its eligibility.
- No quest runtime binding is recorded.
- Unbound hooks are in the detailed quest section; they are not treated as NPC speech here.
- **Proposed manual check (not run):** Start an active attempt with no objectives complete. Trigger one objective and check that the quest stays active. Trigger the rest and check that it completes. Repeat from a fresh attempt starting with each other listed action.

See the detailed design below for other quests, review notes, citations and frozen excerpts.

## Blueprint status
- Status: approved
- Current runtime readiness: runtime_deferred
- GameMind project: frostpeak-byok-live
- Run: c6881241-22e4-4074-b9a8-bce0f76baaf4
- Approved artifact: 06a495bb-e59f-4a99-b01b-f22247a5d5b6 (version 4)
- Frozen evidence snapshot: ffa0af37-8c90-439d-a5c0-0c394daf247b

## Sources
- sample_gdd_frostpeak.md (frozen source 773d2f63-37de-4150-8db5-a98e94a684af)

## Design decisions
- No resolved design decisions are recorded for this run.

## Game summary
- **Description:** Project Frostpeak is an immersive tactical role-playing game set in the frozen ruins of the Northern kingdom of Frostpeak. The player assumes the role of a legendary pathfinder aiding the Frostpeak Resistance in reclaiming their home and restoring the lineage of King Arven from the occupying forces of the Cinder Vanguard.
- **Review notes:** Locally extracted exact source excerpt, not model-authored. Review the cited premise in context.
- **Evidence:** sample_gdd_frostpeak.md (frozen excerpt 41c65b63-baee-4532-a34b-849bfb02d05f)

## Narrative direction
- **Themes:**
  - Tactical role-playing
  - Frozen ruins
  - Elemental conflict
  - Reclamation
- **Lore background:** Project Frostpeak is an immersive tactical role-playing game set in the frozen ruins of the Northern kingdom of Frostpeak. The story centers around the aftermath of the Ember Siege of 842, where the volcanic nation of Vulcana launched an elemental assault to seize geothermal energy and sky-iron deposits.
- **Evidence:** sample_gdd_frostpeak.md (frozen excerpt 41c65b63-baee-4532-a34b-849bfb02d05f)

## Art style direction
- **Visual notes:**
  - High-contrast color palette pairing warm oranges and elemental reds from the Cinder Vanguard against deep icy blues and granite grays of the frozen Northern citadel ruins
  - Characters have sharp, hand-painted textures that highlight the gritty, cold environment
- **Visual theme:** Stylized Dark Fantasy
- **Evidence:** sample_gdd_frostpeak.md (frozen excerpt 2ea9761d-9b97-43b4-b976-1d9eb6396820)

## NPC design
- **Npcs:**
  - Eldrin
    - **Archetype:** Archmage of the Watchtower
    - **Assumptions:**
      - Eldrin is exclusively tied to Quest Hook 0
      - Server-derived dialogue keys and eligibility are unverified implementation proposals, not engine bindings or source facts.
      - Generated dialogue hooks are creative drafts and require narrative approval before runtime use.
      - Dialogue trigger mappings are implementation proposals; a designer must check each situation/line pairing, repeat policy and manual test before runtime use.
    - **Dialogue hooks:**
      - Greetings, seeker of old truths; let us secure the Ash Pass border post together.
      - Stay the course, traveler. The North is counting on you at Ash Pass.
      - The border post is ours and the banner flies high.
    - **Dialogue style:** Formal, slow manner referencing ancient lore history
    - **Fresh dialogue:** True
    - **Source chunk ids:**
      - 2ea9761d-9b97-43b4-b976-1d9eb6396820
    - **Dialogue triggers:**
      - {"text": "Greetings, seeker of old truths; let us secure the Ash Pass border post together.", "trigger": "npc_1_greeting_1", "situation": "Initial meeting at the Ash Pass border post", "eligibility": {"stage": "greeting", "progress": "incomplete", "quest_id": "quest_1", "lifecycle": "active"}, "manual_test": "Setup: Initial meeting at the Ash Pass border post; eligibility stage=greeting, quest=quest_1, lifecycle=active, progress=incomplete. Action: interact. Expect: Greetings, seeker of old truths; let us secure the Ash Pass border post together. Repeat: Once per encounter Action: interact outside this situation; expect this trigger suppressed. Stated resets only; recheck situation eligibility; replay is not automatic. If suppressed with no allowed reset, verify it stays suppressed.", "repeat_policy": "Once per encounter"}
      - {"text": "Stay the course, traveler. The North is counting on you at Ash Pass.", "trigger": "npc_1_progress_2", "situation": "Incomplete state for Ash Pass border post", "eligibility": {"stage": "progress", "progress": "incomplete", "quest_id": "quest_1", "lifecycle": "active"}, "manual_test": "Setup: Incomplete state for Ash Pass border post; eligibility stage=progress, quest=quest_1, lifecycle=active, progress=incomplete. Action: interact. Expect: Stay the course, traveler. The North is counting on you at Ash Pass. Repeat: Loop until resolved Action: interact outside this situation; expect this trigger suppressed. Stated resets only; recheck situation eligibility; replay is not automatic. If suppressed with no allowed reset, verify it stays suppressed.", "repeat_policy": "Loop until resolved"}
      - {"text": "The border post is ours and the banner flies high.", "trigger": "npc_1_completion_3", "situation": "Completion of Ash Pass border post", "eligibility": {"stage": "completion", "progress": "complete", "quest_id": "quest_1", "lifecycle": "completed"}, "manual_test": "Setup: Completion of Ash Pass border post; eligibility stage=completion, quest=quest_1, lifecycle=completed, progress=complete. Action: interact. Expect: The border post is ours and the banner flies high. Repeat: Once Action: interact outside this situation; expect this trigger suppressed. Stated resets only; recheck situation eligibility; replay is not automatic. If suppressed with no allowed reset, verify it stays suppressed.", "repeat_policy": "Once"}
    - **Relationship notes:**
      - High-trust scholar and dialogue advisor
    - **Implementation notes:**
      - Associated only with the Ash Pass border post
      - Create a stable NPC profile for 'Eldrin' and retain its source_chunk_ids in the review trace.
      - Bind each dialogue_triggers entry only while its eligibility holds. Run its manual_test and enforce repeat_policy; these are proposed checks, not executed tests.
      - Do not implement listed assumptions until a designer confirms them.
  - Kaelen
    - **Archetype:** Commander of the Cinder Vanguard garrison
    - **Assumptions:**
      - Kaelen is exclusively tied to Quest Hook 1
      - Server-derived dialogue keys and eligibility are unverified implementation proposals, not engine bindings or source facts.
      - Generated dialogue hooks are creative drafts and require narrative approval before runtime use.
      - Dialogue trigger mappings are implementation proposals; a designer must check each situation/line pairing, repeat policy and manual test before runtime use.
    - **Dialogue hooks:**
      - Strength dictates our survival here; go forth and mine the sky-iron.
      - We need those chunks of raw sky-iron ore from the cliffside veins.
      - Fine work; the sky-iron ore is secured for our strength.
    - **Dialogue style:** Pragmatic, cautious warrior valuing faction standing and strength
    - **Fresh dialogue:** True
    - **Source chunk ids:**
      - 092e6428-0574-4df1-8e9f-a7016012117e
      - 2ea9761d-9b97-43b4-b976-1d9eb6396820
    - **Dialogue triggers:**
      - {"text": "Strength dictates our survival here; go forth and mine the sky-iron.", "trigger": "npc_2_greeting_1", "situation": "Initial meeting regarding sky-iron mining", "eligibility": {"stage": "greeting", "progress": "incomplete", "quest_id": "quest_2", "lifecycle": "active"}, "manual_test": "Setup: Initial meeting regarding sky-iron mining; eligibility stage=greeting, quest=quest_2, lifecycle=active, progress=incomplete. Action: interact. Expect: Strength dictates our survival here; go forth and mine the sky-iron. Repeat: Once per encounter Action: interact outside this situation; expect this trigger suppressed. Stated resets only; recheck situation eligibility; replay is not automatic. If suppressed with no allowed reset, verify it stays suppressed.", "repeat_policy": "Once per encounter"}
      - {"text": "We need those chunks of raw sky-iron ore from the cliffside veins.", "trigger": "npc_2_progress_2", "situation": "Incomplete state for sky-iron mining", "eligibility": {"stage": "progress", "progress": "incomplete", "quest_id": "quest_2", "lifecycle": "active"}, "manual_test": "Setup: Incomplete state for sky-iron mining; eligibility stage=progress, quest=quest_2, lifecycle=active, progress=incomplete. Action: interact. Expect: We need those chunks of raw sky-iron ore from the cliffside veins. Repeat: Loop until resolved Action: interact outside this situation; expect this trigger suppressed. Stated resets only; recheck situation eligibility; replay is not automatic. If suppressed with no allowed reset, verify it stays suppressed.", "repeat_policy": "Loop until resolved"}
      - {"text": "Fine work; the sky-iron ore is secured for our strength.", "trigger": "npc_2_completion_3", "situation": "Completion of sky-iron mining", "eligibility": {"stage": "completion", "progress": "complete", "quest_id": "quest_2", "lifecycle": "completed"}, "manual_test": "Setup: Completion of sky-iron mining; eligibility stage=completion, quest=quest_2, lifecycle=completed, progress=complete. Action: interact. Expect: Fine work; the sky-iron ore is secured for our strength. Repeat: Once Action: interact outside this situation; expect this trigger suppressed. Stated resets only; recheck situation eligibility; replay is not automatic. If suppressed with no allowed reset, verify it stays suppressed.", "repeat_policy": "Once"}
    - **Relationship notes:**
      - Offers high-risk quests and values faction standing above all
    - **Implementation notes:**
      - Associated only with mining sky-iron
      - Create a stable NPC profile for 'Kaelen' and retain its source_chunk_ids in the review trace.
      - Bind each dialogue_triggers entry only while its eligibility holds. Run its manual_test and enforce repeat_policy; these are proposed checks, not executed tests.
      - Do not implement listed assumptions until a designer confirms them.
- **Evidence:** sample_gdd_frostpeak.md (frozen excerpt 2ea9761d-9b97-43b4-b976-1d9eb6396820); sample_gdd_frostpeak.md (frozen excerpt 092e6428-0574-4df1-8e9f-a7016012117e)

## Memory design
- **Unspecified—not assessed.** This design does not define NPC memory; this is not proof of source absence.
- No explicit source detail was extracted.
- **Review notes:** Unspecified, not assessed.; No section-matched source citation supports this output.

## Level design
- **Levels:**
  - Geothermal Vents
    - **Focus:** Vertical cliffside path interspersed with active volcanic vents, sky-iron ore veins, and steam checkpoints, culminating at the monumental East Gate
- **Evidence:** sample_gdd_frostpeak.md (frozen excerpt 092e6428-0574-4df1-8e9f-a7016012117e)

## Gameplay systems
- **Systems:**
  - Guerrilla Attacks and Faction Choice
    - **Description:** Rangers launch guerrilla attacks from the Ash Pass to free the frozen city. Faction choice holds high consequences for gameplay and world state flags.
- **Evidence:** sample_gdd_frostpeak.md (frozen excerpt 092e6428-0574-4df1-8e9f-a7016012117e); sample_gdd_frostpeak.md (frozen excerpt 0e1b9ae2-5843-41fa-8359-6a9e93632d89); sample_gdd_frostpeak.md (frozen excerpt 2ea9761d-9b97-43b4-b976-1d9eb6396820)

## Quest hooks
- **Quests:**
  - Reclaim the Ash Pass border post
    - **Id:** quest_1
    - **Reward:** 100 gold and 250 XP.
    - **Objective:** Reclaim the Ash Pass border post. Players must clear guards and raise the Northern flag.
    - **Objectives:**
      - Clear guards
      - Raise the Northern flag
    - **Dialogue hooks:**
      - See the post at Ash Pass, traveler? Clear its guards and let the Northern flag fly there again.
    - **Source chunk ids:**
      - 092e6428-0574-4df1-8e9f-a7016012117e
    - **Quest state contract (design proposal, not runtime bindings):**

      ```json
      {
        "failure": null,
        "restart": null,
        "version": "1",
        "completion": {
          "mode": "all",
          "lifecycle": "completed",
          "reevaluate_on": "each_objective_update",
          "required_flags": [
            "q1_objective_1",
            "q1_objective_2"
          ]
        },
        "objectives": [
          {
            "flag": "q1_objective_1",
            "event": "q1_objective_1_completed",
            "objective": "Clear guards"
          },
          {
            "flag": "q1_objective_2",
            "event": "q1_objective_2_completed",
            "objective": "Raise the Northern flag"
          }
        ],
        "event_actions": {
          "q1_objective_1_completed": "Clear guards",
          "q1_objective_2_completed": "Raise the Northern flag"
        }
      }
      ```

    - Integration note: Clearing guards and raising the Northern flag must work in either order.
    - Integration note: Structured state proposal: start an attempt active with all objective flags false. While active, each declared objective event sets only its own flag true; preserve other flags. Do not mutate a completed/failed attempt from objective events.
    - Integration note: Completion proposal: reevaluate after each objective update; set lifecycle to completed only when all required_flags are true. Test every partial state and both action orders; event descriptions are not executable bindings or playtest evidence.
    - Integration note: Contract check (not executed): Setup: active; q1_objective_1=false, q1_objective_2=false. Action: interact without an objective event. Expect: active; q1_objective_1=false, q1_objective_2=false; play dialogue only if its declared situation is satisfied.
    - Integration note: Contract check (not executed): Setup: active; q1_objective_1=false, q1_objective_2=false. Action: Clear guards until its proposed event (q1_objective_1_completed) occurs. Expect: active; q1_objective_1=true, q1_objective_2=false. Action: perform remaining objectives (Raise the Northern flag (event: q1_objective_2_completed)). Expect: completed; q1_objective_1=true, q1_objective_2=true. Interact after each step and compare dialogue with its declared situation and repeat policy.
    - Integration note: Contract check (not executed): Setup: active; q1_objective_1=false, q1_objective_2=false. Action: Raise the Northern flag until its proposed event (q1_objective_2_completed) occurs. Expect: active; q1_objective_1=false, q1_objective_2=true. Action: perform remaining objectives (Clear guards (event: q1_objective_1_completed)). Expect: completed; q1_objective_1=true, q1_objective_2=true. Interact after each step and compare dialogue with its declared situation and repeat policy.
    - Integration note: Contract check (not executed): Setup: completed; q1_objective_1=true, q1_objective_2=true. Action: replay each objective event. Expect: completed; q1_objective_1=true, q1_objective_2=true; active-only dialogue must remain suppressed.
    - Review/proposal note: Progress fits every incomplete state including either flag already done
    - Review/proposal note: Server-derived quest keys and state bookkeeping are unverified implementation proposals, not engine bindings or source facts.
    - Review/proposal note: Generated quest dialogue hooks are creative proposals and require design approval before runtime use.
    - Review/proposal note: Quest state contract is an unverified implementation proposal, not an engine binding. Confirm observable events, source ordering and failure/restart rules before integration.
  - Mine Sky-Iron Ore
    - **Id:** quest_2
    - **Reward:** 150 gold and sky-iron gear.
    - **Objective:** Mine 5 chunks of raw sky-iron ore from the cliffside veins.
    - **Objectives:**
      - Mine 5 chunks of raw sky-iron ore from the cliffside veins.
    - **Dialogue hooks:**
      - Five chunks of raw sky-iron from those cliffside veins. Watch your footing.
    - **Source chunk ids:**
      - 092e6428-0574-4df1-8e9f-a7016012117e
      - 0e1b9ae2-5843-41fa-8359-6a9e93632d89
    - **Quest state contract (design proposal, not runtime bindings):**

      ```json
      {
        "failure": null,
        "restart": null,
        "version": "1",
        "completion": {
          "mode": "all",
          "lifecycle": "completed",
          "reevaluate_on": "each_objective_update",
          "required_flags": [
            "q2_objective_1"
          ]
        },
        "objectives": [
          {
            "flag": "q2_objective_1",
            "event": "q2_objective_1_completed",
            "objective": "Mine 5 chunks of raw sky-iron ore from the cliffside veins."
          }
        ],
        "event_actions": {
          "q2_objective_1_completed": "Complete when the player has mined at least 5 chunks of raw sky-iron ore from the cliffside veins."
        }
      }
      ```

    - Integration note: Progress fits zero to four chunks.
    - Integration note: Structured state proposal: start an attempt active with all objective flags false. While active, each declared objective event sets only its own flag true; preserve other flags. Do not mutate a completed/failed attempt from objective events.
    - Integration note: Completion proposal: reevaluate after each objective update; set lifecycle to completed only when all required_flags are true. Test every partial state and both action orders; event descriptions are not executable bindings or playtest evidence.
    - Integration note: Contract check (not executed): Setup: active; q2_objective_1=false. Action: interact without an objective event. Expect: active; q2_objective_1=false; play dialogue only if its declared situation is satisfied.
    - Integration note: Contract check (not executed): Setup: active; q2_objective_1=false. Action: Complete when the player has mined at least 5 chunks of raw sky-iron ore from the cliffside veins. until its proposed event (q2_objective_1_completed) occurs. Expect: completed; q2_objective_1=true. Interact after each step and compare dialogue with its declared situation and repeat policy.
    - Integration note: Contract check (not executed): Setup: completed; q2_objective_1=true. Action: replay each objective event. Expect: completed; q2_objective_1=true; active-only dialogue must remain suppressed.
    - Review/proposal note: Cumulative target reaches or exceeds the required quantity.
    - Review/proposal note: Server-derived quest keys and state bookkeeping are unverified implementation proposals, not engine bindings or source facts.
    - Review/proposal note: Generated quest dialogue hooks, event actions are creative proposals and require design approval before runtime use.
    - Review/proposal note: Quest state contract is an unverified implementation proposal, not an engine binding. Confirm observable events, source ordering and failure/restart rules before integration.
- **Evidence:** sample_gdd_frostpeak.md (frozen excerpt 092e6428-0574-4df1-8e9f-a7016012117e); sample_gdd_frostpeak.md (frozen excerpt 0e1b9ae2-5843-41fa-8359-6a9e93632d89)

## Runtime preview
- No explicit source detail was extracted.
- **Review notes:** Defer runtime.; No section-matched source citation supports this output.; Runtime integration explicitly deferred. Approved design only; no runtime release or materialization.

## Frozen evidence

### sample_gdd_frostpeak.md (frozen excerpt 0e1b9ae2-5843-41fa-8359-6a9e93632d89)

> clear guards and raise the Northern flag. Reward: 100 gold and 250 XP.
> - **Quest Hook 2**: Objective: Mine 5 chunks of raw sky-iron ore from the cliffside veins. Reward: 150 gold and sky-iron gear.

### sample_gdd_frostpeak.md (frozen excerpt 092e6428-0574-4df1-8e9f-a7016012117e)

> elen**: Commander of the Cinder Vanguard garrison. Kaelen is a pragmatic, cautious warrior. He offers high-risk quests and values faction standing and strength above all.
> 
> ## Section 5: Level Design Suggestions
> The starting layout centers on the Geothermal Vents zone. Players navigate a vertical cliffside path interspersed with active volcanic vents, sky-iron ore veins, and steam checkpoints. The level culminates at the monumental East Gate, which remains barricaded by Cinder Vanguard defenses.
> 
> ## Section 6: Quest Hooks
> The golden path includes the following quest lines:
> - **Quest Hook 1**: Objective: Reclaim the Ash Pass border post. Players must clear guards and raise the Northern flag. Reward: 100 gold and 250 XP.
> - **Quest Hook 2**: Objective: Mine 5 chunks of raw sky-iron ore from the cliffside veins. Reward: 150 gold and sky-iron gear.

### sample_gdd_frostpeak.md (frozen excerpt 2ea9761d-9b97-43b4-b976-1d9eb6396820)

> s to free the frozen city. Faction choice holds high consequences for gameplay and world state flags.
> 
> ## Section 3: Art Style Direction
> The visual identity of Project Frostpeak utilizes a Stylized Dark Fantasy theme. We utilize a high-contrast color palette, pairing warm oranges and elemental reds from the Cinder Vanguard's fire engines against deep icy blues and granite grays of the frozen Northern citadel ruins. Characters have sharp, hand-painted textures that highlight the gritty, cold environment.
> 
> ## Section 4: NPC Archetypes
> The game features two key starting NPCs:
> - **NPC Eldrin**: Archmage of the Watchtower. Eldrin serves as a high-trust scholar and dialogue advisor. He speaks in a formal, slow manner and references ancient lore history to guide the player.
> - **NPC Kaelen**: Commander of the Cinder Vanguard garrison. Kaelen is a pragmatic, cautious warrior. He offers high-risk quests and values faction standing and strength above all.
> 
> ## Section 5: Level Design

### sample_gdd_frostpeak.md (frozen excerpt 41c65b63-baee-4532-a34b-849bfb02d05f)

> # Project Frostpeak Game Design Document
> **Version 1.0**
> 
> ## Section 1: Game Summary & Overview
> Project Frostpeak is an immersive tactical role-playing game set in the frozen ruins of the Northern kingdom of Frostpeak. The player assumes the role of a legendary pathfinder aiding the Frostpeak Resistance in reclaiming their home and restoring the lineage of King Arven from the occupying forces of the Cinder Vanguard.
> 
> ## Section 2: Narrative Direction & Lore
> The story centers around the aftermath of the Ember Siege of 842. The volcanic nation of Vulcana, led by Warlord Ignis, launched an elemental assault to seize control of Frostpeak's geothermal energy and rich sky-iron deposits. Today, the Cinder Vanguard guards the mines, while rangers launch guerrilla attacks from the Ash Pass to free the frozen city. Faction choice holds high consequences for gameplay and world state flags.
> 
> ## Section 3: Art Style Direction
> The visual identity of Project Frostpeak utilizes a Stylized
