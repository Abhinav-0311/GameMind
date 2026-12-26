# CyberRakshak: two missions, two lines worth keeping

**Design handoff prototype from a real saved draft.** The draft was not approved: critique failed. The lines below are verbatim, not rewrites. Keep them only if the designer adopts the proposed speaker assignments and triggers.

### Phishing Office · PATCH

**GDD:** [Level 3](cyberrakshak_gdd.md#level-3-phishing-office) uses fake routes, login doors, misleading signs and urgency traps. [PATCH](cyberrakshak_gdd.md#10-patch-companion-system) should be wry and helpful, with scripted dialogue first.

**Keep for completion:** “Fake credentials dodged successfully. You made that phishing trap look completely foolish.” The draft allows this only when the mission is **completed** and progress is **complete**.

**Before wiring:** Define what proves the mission is complete. The draft proposes reaching a secure server door while ignoring fake prompts; the GDD doesn't specify that door or condition. Don't implement the rejected badge-link warning's specific stealth-score penalty.

### Malware Warehouse · Jay

**GDD:** [Level 4](cyberrakshak_gdd.md#level-4-malware-warehouse) uses suspicious downloads, trojan crates, infected files and platform corruption. [Jay](cyberrakshak_gdd.md#5-main-characters) is still Adi's supervisor at this point; no reveal in the speech.

**Keep for entry:** “Welcome to the Malware Warehouse, Adi. Maintain standard protocol and inspect those storage crates closely.” The draft puts this at entry when the mission is **active** and **incomplete**.

**Before wiring:** Decide which objects players avoid, which they inspect, and what action actually completes the mission. The draft says to avoid trojan crates but proposes quarantining all flagged storage crates. Don't bind that until the designer distinguishes those object sets. Neither mission has a source-defined reward in this slice.

**One manual check to run after decisions:** While Phishing Office is incomplete, PATCH's completion line stays silent; it becomes eligible only after the agreed completion event. Jay's entry line is eligible during active Malware Warehouse entry, not after completion. These are proposed checks, not playtest results.

---

## Hold out of the playable script

Both generated **quest hooks are stage directions**, not alternate lines to play:

- Phishing Office: “PATCH warns Adi about incoming urgency traps and misleading signboards.”
- Malware Warehouse: “Jay reminds Adi to follow standard containment protocol for storage items.”

The other four NPC lines need edits or rejection; the [line-by-line review](../acceptance/2026-11-26-cyberrakshak-first-draft.md#first-draft-dialogue-grade) records why. The fixed repeat policy refers to individual objects and mission resets; the saved progress mappings only encode quest lifecycle and stage, not an object ID or an event binding. The draft also proposes failure/restart rules; none has been tested or approved.

### Technical receipt

Saved draft v1 `185964cf-6c36-445f-b089-776b049a4135`, run `224a19e0-a513-448b-a4c1-f0470f0fd01a`, frozen snapshot `8503dc2c-6fd8-4809-a4dd-0faef37f67e2`. The kept lines map to `npc_1_completion_3` on `quest_1` and `npc_2_greeting_1` on `quest_2`. These identify draft records, not Unity events. Both persisted quest runtime values and rewards are null. The QA draft, report, and screenshots remain unchanged; this page is not a governed export.

**Handoff test:** Give a developer this page and the [Ash Pass page](ash-pass-quest-handoff.md), without the raw JSON. Ask them to identify the line they would use, when it plays, and the decision blocking implementation. On Ash Pass the goal is established and the wiring is open; on CyberRakshak the completion conditions are still proposals. If the reader can't tell those apart, fix the layout before building a dashboard view. This comparison has not been tested with a developer.
