# Encounter persistence

Block Initiative keeps the active encounter in durable browser storage so an accidental reload, tab close, browser restart, or host-page refresh does not silently discard combat state.

## Lifecycle

- Encounter changes are saved automatically in the current browser profile.
- There is no automatic expiration or reload-time reset.
- The tool restores the saved encounter when it starts again on the same origin.
- The user must choose **Reset encounter** to clear the saved state and return to a blank encounter.
- Reset is intentionally confirmed before the stored encounter is removed.

This persistence is local browser persistence. It is not account synchronization and does not make the main Dorks & Dice site the owner of encounter state. Cross-device or shared campaign encounter storage can be added later as a separate host-backed capability.

## Persisted state

An encounter save is a complete encounter snapshot. The browser snapshot retains the encounter roster and stable combatant IDs, every Standard and Kaiju block, player/enemy/other-side grouping, tactical-group mode, Block/Standard initiative mode, campaign association, initiative preview/manual ordering, combatant-reorder baseline and undo history, current round and active block, per-combatant Acted history by round, ordinary HP, complete Kaiju combat state including exploitation-effect descriptions, Finishing Blow damage keyed by turn and the original defeat round used for Death Rattle timing, per-combatant Legendary Actions descriptions and manual use counters, tracked condition names/levels/notes plus durable Rules Core identity and links, and projected Rules Core monster information already handed to the tool, and manual duplicate-family identity used by the "+ Another" workflow.

Legacy saves that used the retired shared-roll tactical-group selector remain supported. During restoration, the saved group roll is projected into the current tactical-group representation so the encounter can resume without changing its effective initiative placement.

Block type is not a persistence filter. A Kaiju block is part of the encounter and is saved/restored with the same completeness requirement as a Standard block.

When a running encounter is restored, Block Initiative rebuilds the roster and initiative preview, starts the encounter, and advances through the deterministic turn-state API until it reaches the saved round and active turn. This keeps the existing application and server initiative engine authoritative rather than introducing a second client-only initiative implementation.

## Boundaries

The current storage schema is version 4. Version 1 through version 3 automatic and named saves are normalized into the version 4 model on read, including inferred initiative mode, single-round Acted markers, legacy condition links, legacy Finishing Blow turn damage, and safe defaults for newer runtime fields. Successful promotion writes the v4 snapshot and retires the migrated legacy key so an obsolete encounter can not later reappear.

Restore readiness is event-driven. A saved encounter waits for the initiative service and, when applicable, its campaign catalog/selection instead of failing because of a short network timeout. Automatic saving remains suspended until those dependencies and the encounter itself are restored.

Stored data is normalized before restoration. Malformed roster, preview, block, or turn-state structures are not passed through to the encounter runner. Unknown or malformed saved data is not silently deleted; the reset control remains the explicit destructive action. Restore failures likewise leave the saved snapshot in place so the user can retry or intentionally reset it.

The implementation uses the explicit Block Initiative render/event lifecycle. It does not add a MutationObserver for application-owned DOM.

### Combat Group identifier cutover

Initiative requests and responses use `groupId` instead of `allianceId`. This development-only breaking rename intentionally does not migrate prior saved initiative state containing the old field. Existing test encounters may need to be recreated. Tactical-group identifiers and roster group identifiers retain their existing independent meanings.

### Participation and statblock refresh

Use **Manage combatant → Mark out of combat** to keep a defeated, fled, or otherwise inactive combatant on the roster without taking turns. **Next block** skips blocks with no participants. Other members of a mixed block can still act. **Return to combat** restores eligibility without rerolling initiative. This is a DM decision, not a rule inferred from 0 HP or from a condition. Automatic and named saves retain the decision. Reset clears it with the encounter.

Saved Rules Core links carry navigation metadata, not previously computed stats. The tracker re-reads the selected creature and scaling parameters when the encounter opens. Current HP, original initiative rolls, and manual overrides remain encounter data and are not reset by the refresh.

### Character Sheet damage handoff

After a typed damage roll on the Character Sheet, **Send to Tracker** places the latest roll in a browser-local draft for five minutes. In the running encounter, open the intended combatant’s HP popover and choose **Use Sheet damage**. This claims the draft and fills the adjustment amount, but does not change HP. Review the original damage type and amount, adjust for target effects, then subtract. Setup HP, automatic saves, and named encounter saves do not contain the handoff. This does not decide whether an attack hit, apply criticals or defenses, or send data to another device.

Native creature damage rolls can also be sent in the other direction. **Send to Sheet** stages the last roll, including each damage component, in the same browser for five minutes. Open the intended character and choose **Use Tracker damage**. This does not select the character, decide if the attack hit, or apply damage automatically.
