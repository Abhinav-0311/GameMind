# CyberRakshak dashboard demo

GameMind turns an indexed game design document (GDD) into a cited quest and NPC dialogue brief. In this walkthrough, an operator catches a misleading quest trigger, requests a focused revision, then approves and downloads the corrected design.

The December 22 browser run used Gemini Flash-Lite for generation, critique, revision, and a fresh critique. GameMind ran planning and evidence selection locally. The approved design leaves Unity integration deferred. [Release ledger, E141–E142](../../MVP.md#8-evidence-ledger)

## Three-minute presenter script

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:30 | **Sources** and the indexed CyberRakshak GDD | “CyberRakshak is a game about navigating cybersecurity hazards. I’m turning one mission into a handoff a teammate can review.” |
| 0:30–1:05 | **Design Agent**, the Phishing Office objective, and a cited GDD excerpt | “GameMind selects relevant passages locally and asks Gemini to draft the quest and PATCH’s dialogue. I can open the evidence behind the result.” |
| 1:05–1:50 | The original review and the saved revision | “The first draft made avoiding hazards part of the win condition. Review caught that despite a clean automated critique. The revision makes reaching the safe exit sufficient and removes the extra penalties.” |
| 1:50–2:30 | Corrected completion event, PATCH’s three triggers, and explicit approval | “PATCH greets Adi after acceptance, gives an in-office hint, and speaks after Adi reaches the exit. I approve the exact revised draft after checking it against the source and the mission request.” |
| 2:30–3:00 | **Download technical brief**, then open the Markdown | “The brief preserves the quest rules, dialogue, and frozen evidence. It marks runtime integration as deferred.” |

## Rehearse from the saved run

Use the December 22 run with ID `164c16a3-8d81-453e-97ca-1c0f09a1e6c9` if its QA workspace is available. The evidence ledger points to the downloaded Markdown, before-and-after drafts, and browser screenshots. If the workspace is unavailable, present those saved files and label the walkthrough as a replay. Keep the original export intact. [Release ledger, E142](../../MVP.md#8-evidence-ledger)

## Reproduce in a fresh workspace

1. Follow the hosted DEV [quickstart](../../README.md#quickstart--synthetic-frostpeak-hosted-dev-profile). For this path, enable `DESIGN_AGENT_LOCAL_PLANNER_ENABLED=true` and set `DESIGN_AGENT_FALLBACK_TO_MOCK=false` before backend startup.
2. In **Sources**, upload the [CyberRakshak GDD](cyberrakshak_gdd.md) as a GDD. After indexing, select **Start design review**.
3. Use the single-mission objective below. Enable **Generate fresh dialogue** and **Defer runtime integration**, then review the hosted consent prompt before starting.
4. In **Design Agent**, inspect the proposed completion event, PATCH’s dialogue eligibility, the citations, and the critique. If the draft adds penalties or makes hazard avoidance a condition of completion, request a focused revision. Read the corrected draft and its fresh critique before approving.
5. Approve the reviewed draft, select **Download technical brief**, and open the Markdown. Check the safe-exit event, all three dialogue triggers, and the cited source excerpts.

> Design one Phishing Office mission for Adi. PATCH is the sole speaker. Adi reaching the safe exit is the one completion event. Fake login doors, urgency traps, and misleading signs are recoverable hazards. Keep failure, restart, perfect-play requirements, penalties, rewards, and new props out of this slice. Give PATCH one short post-acceptance greeting, one progress hint valid anywhere in the office, and one exit line. Keep each line under 16 words and compatible with a player who encountered a trap. Defer runtime integration.

The recorded run needed a focused revision. A fresh run may produce different dialogue, surface other review issues, or encounter a provider error. The unaided developer session and final release sign-off are still open. [Dashboard release checklist](../../MVP.md#6-dashboard-mvp-release-checklist)
