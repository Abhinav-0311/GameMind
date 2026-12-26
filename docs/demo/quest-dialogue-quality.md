# Can an indie developer keep the dialogue?

**Offline editorial baseline, 25 November 2026 · P2.1–P2.5.** Read both GDDs, the saved R7–R9 first and corrected artifacts, and the retained CyberRakshak failed-run records. This is one editorial assessment, not a developer study, a new provider run or an acceptance result.

## The bar

Grade each line **Keep** (ready to use at its declared trigger), **Edit** (safe facts and stage, but sounds like UI text, repeats another line, or needs voice work), or **Reject** (wrong/ambiguous required action, unsourced mechanic, contradictory stage or story). Missing requested lines count separately, not as unwritten “keeps.” Check content against the source first, then the line against every state where it can play. Label all speaker assignments and failure/restart choices not established by the GDD as proposals.

| Source slice | Facts the reviewer must protect | Check what the player hears |
| --- | --- | --- |
| [Frostpeak §§4 and 6](sample_gdd_frostpeak.md#section-4-npc-archetypes) | Ash Pass: **clear the guards and raise the Northern flag**; no source-required order or guard count; **100 gold + 250 XP**. Mine **5 raw sky-iron chunks from the cliffside veins**; **150 gold + sky-iron gear**. Eldrin is a formal Watchtower scholar; Kaelen is a cautious Cinder Vanguard commander. No canonical speaker-to-quest assignment. | A greeting fits its declared availability. An Ash Pass progress line works with neither action done and with either one done. Mining progress works at 0 and 4, completion only when the target of 5 is met. No new deadline, delivery or hand-in. A quest hook must do more than repeat an objective or a nearby NPC line. |
| [CyberRakshak §§5, 9–11](cyberrakshak_gdd.md#9-story-mode-level-plan) | Phishing Office: deceptive routes, fake login doors and urgency traps. Malware Warehouse: suspicious files/crates and malware enemies that corrupt platforms. PATCH is short, helpful and funny; use scripted/rule-based cues. Jay presents as a supervisor before the reveal; do not expose his betrayal here. No invented mission reward, unlock or required mechanic. | Judge fictional game cues, not real-world procedures. A PATCH warning reacts to its named in-game object or event, not “cybersecurity” generally. Jay sounds like a supervisor and does not reuse PATCH's joke. If a completion line assumes a mission outcome not in the GDD, the completion condition must be an explicit, reviewable design proposal. |

## What the saved drafts actually earn

Scope: all six quest hooks in the [R7–R9 batch](../acceptance/2026-10-30-repeatability-3.md), before and after the real correction. Reasons below are editorial judgments on these lines, not approval signals.

| Line | First draft | Corrected | Judgment |
| --- | --- | --- | --- |
| R7 Ash Pass | “Secure the border post for our forces.” | “Clear the guards at the Ash Pass border post and raise the Northern flag.” | **Reject → Edit.** Both required actions restored; still a task label. |
| R7 sky-iron | “Gather the raw materials from the cliffside.” | “Mine exactly five chunks of raw sky-iron ore from the cliffside veins.” | **Reject → Edit.** Material and quantity restored; no character voice. |
| R8 Ash Pass | “Eldrin: Keep your resolve steady against the Cinder Vanguard in the Ash Pass.” | “Eldrin: Clear the guards in the Ash Pass and raise the Northern flag.” | **Reject → Edit.** The first hook duplicates the NPC progress line and omits the task. The second gets the facts right but could be spoken by anyone. |
| R8 sky-iron | “Kaelen: Make sure you extract the raw sky-iron ore from the cliffside veins without delay.” | “Kaelen: Mine exactly five chunks of raw sky-iron ore from the cliffside veins.” | **Reject → Edit.** Fixed the missing count and unsourced urgency in the hook only. The separate NPC line still says “without delay.” |
| R9 Ash Pass | “Secure the perimeter at Ash Pass and plant our banner.” | “At the Ash Pass border post, please clear the guards and raise the Northern flag.” | **Reject → Edit.** “Our banner” is ambiguous in a faction game. The correction names the flag; “please” alone doesn't establish voice. |
| R9 sky-iron | “Extract 5 chunks of raw sky-iron ore from the cliffside veins.” | “Mine exactly five chunks of raw sky-iron ore from the cliffside veins.” | **Edit → Edit.** Both lines communicate the right task; neither is much more than the objective. |

**Count:** First drafts **0 Keep / 1 Edit / 5 Reject**; corrected **0 Keep / 6 Edit / 0 Reject**. The correction feature restored facts without disturbing other fields. It did not produce six lines worth shipping as written.

NPC trigger spot-check, separate from the hook counts:

- **Keep, R9 Eldrin greeting:** “Greetings, pathfinder. The ancient stones of the watchtower bear witness to our long endurance against the Cinder Vanguard.” Formal and grounded in the character; this mapping is independent of quest lifecycle.
- **Keep, R9 Kaelen completion:** “Impressive haul. The Vanguard recognizes your strength.” Fits the character and the completed mining quest **if** the designer adopts the proposed speaker association; it doesn't require a new hand-in.
- **Reject as wired, R8 Eldrin greeting:** “Greetings, pathfinder. The Watchtower remembers the ancient lore of King Arven.” The words could be useful, but “Initial encounter before quest acceptance” conflicts with `lifecycle=active`. The assembler derives active eligibility for a quest-linked greeting; the displayed situation comes from the model. Changing the label does not implement a genuine pre-acceptance trigger. [Assembly](../../backend/app/design_agent/content_draft.py#L409)
- **Reject as written, R8 Kaelen progress:** “Make sure you extract the raw sky-iron ore from the cliffside veins without delay.” No timer is established. The successful field correction targeted the quest hook, not this separate spoken mapping.
- **Don't score R7 as a missing-stage failure:** It only supplied NPC greetings, but this batch did not explicitly request fresh stage-specific dialogue. That makes it insufficient evidence for the release criterion, not a violation of a request it never received.

**CyberRakshak result: unscored.** In `<QA_DIR>/qa-two-case-20261023/cyberrakshak/`, the two saved run records failed at generation and planning respectively; neither has a current draft. [Historical scripted-provider QA](../validation/phase-4-cyberrakshak-scorecard-2026-07-29.md) cannot fill that slot. The table above is the answer key for a real second case, not evidence that it passed or failed writing quality.

## Fix the task we give the model first

R8's frozen snapshot contains the voice descriptions and both quest lines; a broad retriever rewrite is not the first justified fix. I did not recapture the full wire prompt in this review. The [shared generation instruction](../../backend/app/design_agent/nvidia_provider.py#L569) already asks for spoken, non-copied hooks and tells the model how progress/completion should behave. But these runs used the [Decisions page's generic blueprint objective](../../frontend/src/app/decisions/page.tsx#L169), with fresh dialogue off. The corrections asked for short spoken lines and precise facts. They restored the facts; the evidence does not isolate the model's ability to write with an explicit voice-and-stage brief.

The smallest change is **two concrete briefs in the existing [Design Agent setup](../../frontend/src/app/design-agent/page.tsx#L510)**, with **Generate fresh dialogue** on. Keep them as human direction, not edits to either GDD or baked-in system prompts. Use the existing repeat-policy field, keep author-approved settings and don't invent a missing engine binding. No change to provider, schema, retrieval, approval or dashboard code is needed to test this.

**Frostpeak — design objective**

> Draft the Ash Pass and sky-iron quest handoff with Eldrin and Kaelen. Write one fresh greeting, one progress line, and one completion line per NPC. Use Eldrin's formal Watchtower voice and Kaelen's cautious, pragmatic voice. A quest hook must sound like a character speaking, not a task label or a repeat of an NPC progress line. Ash Pass progress must make sense after neither or either action, and mining progress at zero and four chunks. Keep both Ash Pass actions, the five-chunk total, both rewards and faction roles as written. Mark speaker associations as proposals. Don't add a deadline, return, delivery or new mechanic.

Repeat policy: **Greeting once per playthrough. Progress and completion once per eligible stage per attempt. Reset stage speech only on explicit player-confirmed restart.**

**CyberRakshak — design objective**

> Draft a two-mission handoff for Phishing Office and Malware Warehouse using PATCH and Jay. For each character write a brief opening, an in-scene progress reaction or warning, and a completion line. PATCH is quick, wry and helpful; Jay is a professional supervisor before the reveal. Use a specific fictional object or event from each level rather than a lecture. Keep quest hooks distinct from NPC lines. Preserve the scripted/rule-based design. Label any proposed mission-completion condition as a proposal; don't invent a reward, unlock, new game mechanic or early reveal.

Repeat policy: **Link/file warnings once per object per mission attempt; firewall warnings once per barrier per mission attempt. Reset only on mission restart, never scanner bypass.**

## Next gate: one first draft per game

Use a separately authorized, bounded DEV check on two isolated workspaces. Keep Flash-Lite and the current pipeline. Capture the actual objective, fresh-dialogue flag, frozen evidence, provider, attempts and first saved draft. No rerolls. Judge the first draft **before** correction, recording a path, quote, source and Keep/Edit/Reject per line. After at most one eligible focused correction, score again separately. The R7–R9 corrections targeted quest hooks, not NPC speech. The spoken-line target now exists (MVP E85), but a useful hosted correction through it still needs proof.

Proceed only if each requested stage has usable in-character speech, both quest slices preserve the source facts, and no unsupported mechanic is presented as fact. A missing/failed draft is recorded as such. If facts are absent from the request, fix retrieval/compaction; if stage semantics fail despite the right brief, diagnose the exact field contract; if the model sees the right evidence but the writing is still generic, compare one generation-only challenger on the same two briefs and log cost and latency. Don't treat one draft per game as general reliability evidence. Get a developer's judgment on the [handoff layout](ash-pass-quest-handoff.md) before coding the dashboard view.
