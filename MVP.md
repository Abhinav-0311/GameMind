# GameMind release record

The dashboard MVP and the Windows Unity proof slice are complete for the portfolio release. The owner accepted the operator walkthrough. Independent developer testing was deferred.

## Acceptance

| ID | Verified outcome |
| --- | --- |
| MVP.1 | Local installation, authenticated accounts, and project isolation |
| MVP.2 | Indexed GDD, cited draft, critique, and targeted revision |
| MVP.3 / P4.2 | Explicit approval and immutable Markdown download |
| MVP.4 / P5.3 | Dashboard walkthroughs on Frostpeak, CyberRakshak, and Last Seed Ferry |
| P6.4 | CyberRakshak dialogue, acceptance, hints, and safe-exit completion in the Windows player |

## Evidence ledger

| ID | Example | Verification | Scope |
| --- | --- | --- | --- |
| E163 | <QA_DIR>/unity-slice/demo/GameMind-CyberRakshak-Unity-Demo.mp4 · dashboard-runtime-bundle.json · verified-demo-progress.json | Recorded the saved CyberRakshak design approval, the approved and materialized QA bundle in Blueprint Studio, and the Windows player playing PATCH dialogue, accepting the quest, revealing three hints, and completing it at the safe exit. The completed backend record matched the quest ID in the recorded dashboard bundle. The captioned MP4 decoded end to end and showed the completed card. | P6.4 verified. The approved design and the explicit runtime binding are shown as separate steps. Zero Gemini requests. |
| E168 | [Approved Frostpeak BYOK brief](docs/demo/frostpeak-approved.md) · <QA_DIR>/local-byok-frostpeak-live/ · P4.2, P5.3 | One new Gemini request returned a valid, finding-free critique of saved revision 2. Source review checked both objectives and rewards, both Ash Pass action orders, the five-chunk mining threshold and the NPC lines against their eligibility. Confirmed proposals and approved through the dashboard. The immutable artifact `06a495bb-e59f-4a99-b01b-f22247a5d5b6` preserved the reviewed quest and NPC sections. The dashboard download matched the export endpoint byte for byte. | Local visitor-key path verified from save and generation to approved design-only download. No regeneration during the final retry. Vercel public demo returned HTTP 200 with no deployment changes. |

Historical development logs are available in Git at `2aed8f1`. The [README](README.md) links the public demo, both approved examples, and local setup. The public demo uses a recording. Live generation requires a local installation and the user's Gemini key.
