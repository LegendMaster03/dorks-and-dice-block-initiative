# Encounter workspace

The tracker separates three simultaneous DM tasks:

- **Turn order:** Jump to combatants without advancing. The server-returned round and active turn/block remain the only source of progression.
- **Combatant tracker:** Compact rows retain rolled initiative, drag reordering, current HP adjustment, condition controls, participation and acted markers. Standard Initiative uses one visual list of individual turns. Block Initiative groups consecutive same-side combatants visually, using the server-supplied blocks.
- **Combatant details:** Select a row for AC profiles, existing statblock reference actions, legendary actions and Kaiju controls. Expand to a full-width detail surface when needed. In the player-facing Hide stats view, the detail surface and DM actions are hidden.

The selected card's detail slots are mounted into the inspector by the existing card renderer. The actual nodes, listeners and feature-owned state move with their card; the inspector does not create a second state model. The HP editor stays inline. The setup turn order preview is a debounced, non-publishing request to the existing initiative API. It cannot advance the encounter or adjudicate a tie. Start and Resume still use the existing reviewed path.

The four AC profile labels are Standard, Touch, Flat-Footed and Exposed Touch. Rules Core's existing native projection supplies Exposed Touch where resolved; no value is inferred for legacy sources or manual entries. The optional manual field is preserved in browser saves and absent older values remain blank.

The tool continues to inherit the host theme and navigation. Anonymous/manual use remains supported.

## Manual browser acceptance

Run separately from normal CI against a disposable standalone service. Do not point these scripts at a deployed service or real player data.

1. Build the frontend and start the standalone Block Initiative service on port 5198.
2. If Playwright is not already installed locally, install it into the client workspace without changing the dependency manifests:

   ```sh
   cd src/BlockInitiative.Web/Client
   npm install --no-save --package-lock=false playwright
   npx playwright install chromium
   cd ../../..
   ```

3. Run the browser checks:

   ```sh
   node tests/browser/encounter-workspace.cjs
   node tests/browser/encounter-workspace-kaiju.cjs
   ```

Use `BLOCK_INITIATIVE_TEST_URL` for a different local port, or `CHROMIUM_EXECUTABLE_PATH` for an installed Chromium executable. The scripts exercise the real standalone API and generate screenshots in temporary directories. Hosted Rules Core statblocks, authorized campaign imports and character-sheet integration require a separate authenticated development deployment check.

New complex combatants use [combatant procedures](combatant-procedures.md). Legacy Kaiju saves remain readable.
