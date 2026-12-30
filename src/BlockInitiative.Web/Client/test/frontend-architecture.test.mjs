import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { chooseHealthEditor } from "../.test-dist/encounter-card-model.js";

test("card-owned HP editor survives later enhancement passes without pre-rebuild rescue", async () => {
    const firstEditor = { id: "first-hp-editor" };
    const replacementEditor = { id: "replacement-hp-editor" };

    assert.equal(chooseHealthEditor(firstEditor, null), firstEditor, "first pass should take the editor from the health row");
    assert.equal(chooseHealthEditor(null, firstEditor), firstEditor, "later passes should preserve the card-owned editor");
    assert.equal(chooseHealthEditor(replacementEditor, firstEditor), replacementEditor, "a newly rendered health editor should replace stale ownership");

    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const polishSource = await readFile(path.resolve(testDirectory, "../src/encounter-runner-polish-ui.ts"), "utf8");
    const quickStatsSource = await readFile(path.resolve(testDirectory, "../src/combatant-quick-stats-ui.ts"), "utf8");
    assert.doesNotMatch(polishSource, /preserve-runner-health-controls|function preserveHealthControls/);
    assert.match(quickStatsSource, /const reusableCards = collectEncounterCards\(stack\)/);
    assert.match(quickStatsSource, /renderEncounterCard\(reusableCards\.get\(combatantId\)/);
});


test("combat state mounts directly into renderer-owned card state", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const standardState = await readFile(
        path.resolve(testDirectory, "../src/combat/standard-combat-state.ts"),
        "utf8");
    const kaijuState = await readFile(
        path.resolve(testDirectory, "../src/combat/kaiju-combat-state.ts"),
        "utf8");
    const quickStats = await readFile(
        path.resolve(testDirectory, "../src/combatant-quick-stats-ui.ts"),
        "utf8");

    assert.match(standardState, /mountEncounterCardState\(card, "health", healthRow\)/);
    assert.match(kaijuState, /mountEncounterCardState\(card, "kaiju", panel\)/);
    assert.doesNotMatch(standardState, /data-combat-dashboard/);
    assert.doesNotMatch(kaijuState, /data-combat-dashboard/);
    assert.doesNotMatch(quickStats, /function integrateCombatState|integrateCombatState\(/);
});

test("setup initiative modifier is restored to the primary Mod column after combat-stats enhancement", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(path.resolve(testDirectory, "../src/roster/combatant-field-ui.ts"), "utf8");

    assert.match(source, /registerAfterRender\("combatant-fields",\s*20/);
    assert.match(source, /registerAfterRender\("combatant-field-placement",\s*130/);
    assert.match(source, /const details = blockTypeInput\?\.closest\("details"\)/);
    assert.match(source, /modifierField\.parentElement !== main/);
    assert.match(source, /initiativeWrap\.before\(modifierField\)/);
    assert.doesNotMatch(source, /primaryFieldsReady === "true"\) continue/);
});

test("setup exposes all four AC profiles for players, monsters, and Kaiju", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(
        path.resolve(
            testDirectory,
            "../src/encounter-setup-polish-ui.ts"),
        "utf8");
    const quickStats = await readFile(
        path.resolve(
            testDirectory,
            "../src/combatant-quick-stats-ui.ts"),
        "utf8");

    assert.match(
        source,
        /registerAfterRender\("encounter-setup-polish",\s*135/);
    assert.match(source, /setup-armor-class/);
    assert.match(source, /setup-touch-armor-class/);
    assert.match(source, /setup-flat-footed-armor-class/);
    assert.match(source, /bi-setup-ac-profiles/);
    assert.match(source, /bi-setup-ac-profile-fields/);
    assert.match(source, /setup-exposed-touch-armor-class/);
    assert.match(source, /isPlayer = card\.dataset\.alliance === "players"/);
    assert.match(source, /if \(!isPlayer && !sourcePanel\)/);
    assert.match(source, /definition.quickStat === "armor-class" \? group : profileFields/);
    assert.match(quickStats, /"touch-armor-class"/);
    assert.match(quickStats, /"flat-footed-armor-class"/);
    assert.match(quickStats, /"Touch AC"/);
    assert.match(quickStats, /"Flat-Footed AC"/);
});
test("encounter AC metric is visually larger than the generic secondary metric", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(path.resolve(testDirectory, "../src/encounter-card-layout-ui.ts"), "utf8");

    assert.match(source, /bi-card-secondary-stat>strong\{font-size:1\.05rem/);
    assert.match(source, /bi-card-secondary-stat\[data-stat='ac'\]>strong\{font-size:1\.45rem\}/);
});

test("one setup action builds blocks and continues into start or resume", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(path.resolve(testDirectory, "../src/encounter-setup-polish-ui.ts"), "utf8");

    assert.match(source, /\[data-action='preview'\]/);
    assert.match(source, /block-initiative:preview/);
    assert.match(source, /requiresAdjudication/);
    assert.match(source, /registerAfterRender\("encounter-start-flow",\s*170/);
    assert.match(source, /\^\(Start encounter\|Resume encounter\)\$/);
    assert.match(source, /action\.click\(\)/);
    assert.match(source, /button\.textContent = "Start encounter"/);
    assert.match(source, /button\.textContent = "Apply changes & resume"/);
});

test("encounter initiative header shows the rolled total without repeating the modifier", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const affordancesSource = await readFile(path.resolve(testDirectory, "../src/encounter-card-affordances-ui.ts"), "utf8");
    const quickStatsSource = await readFile(path.resolve(testDirectory, "../src/combatant-quick-stats-ui.ts"), "utf8");

    assert.match(affordancesSource, /bi-card-initiative-total/);
    assert.doesNotMatch(affordancesSource, /bi-card-initiative-modifier/);
    assert.match(affordancesSource, /suppressDuplicateInitiativeFact\(card\)/);
    assert.match(quickStatsSource, /appendFact\(facts,\s*"Init",\s*initiative/);
});

test("encounter runner exposes reversible advancement through stable action identifiers", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const runnerSource = await readFile(
        path.resolve(testDirectory, "../src/application/encounter-runner.ts"),
        "utf8");
    const persistenceSource = await readFile(
        path.resolve(testDirectory, "../src/encounter-persistence.ts"),
        "utf8");

    assert.match(
        runnerSource,
        /this\.history\.push\([\s\S]*this\.session\.state/);
    assert.match(runnerSource, /private undoAdvance\(\)/);
    assert.match(runnerSource, /dataset\.action = "previous-turn"/);
    assert.match(runnerSource, /dataset\.action = "next-turn"/);
    assert.match(persistenceSource, /EncounterRestoreSession/);
});

test("enemy duplication does not reschedule enhancement for every input or change event", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(path.resolve(testDirectory, "../src/roster/enemy-duplicate-ui.ts"), "utf8");

    assert.doesNotMatch(source, /root\.addEventListener\(\s*["']input["']/);
    assert.doesNotMatch(source, /root\.addEventListener\(\s*["']change["']/);
});

test("application frontend does not use MutationObserver as a render lifecycle", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const sourceDirectory = path.resolve(testDirectory, "../src");
    const names = await readdir(sourceDirectory);
    const offenders = [];

    for (const name of names.filter(name => name.endsWith(".ts"))) {
        const content = await readFile(path.join(sourceDirectory, name), "utf8");
        if (content.includes("MutationObserver")) offenders.push(name);
    }

    assert.deepEqual(offenders, []);
});


test("combat state and persistence address runner state by combatant identity", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const coordinator = await readFile(
        path.resolve(testDirectory, "../src/combat-state-ui.ts"),
        "utf8");
    const capture = await readFile(
        path.resolve(testDirectory, "../src/persistence/encounter-capture.ts"),
        "utf8");
    const restore = await readFile(
        path.resolve(testDirectory, "../src/persistence/encounter-restore.ts"),
        "utf8");

    assert.match(coordinator, /findRunnerCard\(root, combatant\.id\)/);
    assert.match(capture, /runnerCard\(root, combatant\.id\)/);
    assert.match(restore, /runnerCard\(root, combatant\.id\)/);
    assert.doesNotMatch(capture, /data-combat-dashboard/);
    assert.doesNotMatch(restore, /data-combat-dashboard/);
});

test("encounter card modules delegate direct-child ordering to the card renderer", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const quickStats = await readFile(path.resolve(testDirectory, "../src/combatant-quick-stats-ui.ts"), "utf8");
    const affordances = await readFile(path.resolve(testDirectory, "../src/encounter-card-affordances-ui.ts"), "utf8");
    const polish = await readFile(path.resolve(testDirectory, "../src/encounter-runner-polish-ui.ts"), "utf8");
    const renderer = await readFile(path.resolve(testDirectory, "../src/encounter-card-renderer.ts"), "utf8");

    assert.match(quickStats, /renderEncounterCard\(reusableCards\.get\(combatantId\)/);
    assert.match(quickStats, /mountEncounterCardSlot\(row, "quick-stats", panel\)/);
    assert.match(affordances, /mountEncounterCardSlot\(card, "initiative", display\)/);
    assert.match(affordances, /mountEncounterCardSlot\(card, "context", wrapper\)/);
    assert.match(renderer, /mountEncounterCardSlot\(card, "metrics", layout\.metricLine\)/);
    assert.match(polish, /renderEncounterCardMetrics\(card, \{/);
    assert.match(polish, /touchArmorClass/);
    assert.match(polish, /flatFootedArmorClass/);
    assert.doesNotMatch(polish, /mountEncounterCardSlot\(|function normalizeHeaderOrder/);
});


test("runner conditions are composed directly into card context without dashboard relays", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const tracking = await readFile(path.resolve(testDirectory, "../src/conditions/condition-tracking-ui.ts"), "utf8");
    const affordances = await readFile(path.resolve(testDirectory, "../src/encounter-card-affordances-ui.ts"), "utf8");
    const quickStats = await readFile(path.resolve(testDirectory, "../src/combatant-quick-stats-ui.ts"), "utf8");
    const runtime = await readFile(path.resolve(testDirectory, "../src/frontend-runtime.ts"), "utf8");

    assert.match(tracking, /export function ensureRunnerConditionEditor/);
    assert.match(affordances, /ensureRunnerConditionEditor\(root, combatantId\)/);
    assert.doesNotMatch(quickStats, /function integrateConditions|integrateConditions\(root, runner\)/);
    assert.doesNotMatch(runtime, /initializeConditionLayoutUi/);
});


test("runner card structure does not rebuild for round or active-turn changes alone", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(path.resolve(testDirectory, "../src/combatant-quick-stats-ui.ts"), "utf8");

    const signatureBlock = source.match(/const signature = JSON\.stringify\(\{[\s\S]*?\}\);/)?.[0] ?? "";
    assert.match(signatureBlock, /blocks:/);
    assert.match(signatureBlock, /combatants:/);
    assert.match(signatureBlock, /groupName\(root, combatant\.tacticalGroupId\)/);
    assert.doesNotMatch(signatureBlock, /round:/);
    assert.doesNotMatch(signatureBlock, /activeBlockId:/);
});



test("retired runner dashboard relays are absent from active frontend modules", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const tracking = await readFile(
        path.resolve(testDirectory, "../src/conditions/condition-tracking-ui.ts"),
        "utf8");
    const coordinator = await readFile(
        path.resolve(testDirectory, "../src/combat-state-ui.ts"),
        "utf8");
    const standardState = await readFile(
        path.resolve(testDirectory, "../src/combat/standard-combat-state.ts"),
        "utf8");
    const kaijuState = await readFile(
        path.resolve(testDirectory, "../src/combat/kaiju-combat-state.ts"),
        "utf8");

    assert.doesNotMatch(tracking, /ensureConditionDashboard|bi-condition-dashboard/);
    assert.doesNotMatch(tracking, /function enhanceRunner/);
    for (const source of [coordinator, standardState, kaijuState]) {
        assert.doesNotMatch(source, /bi-combat-dashboard|bi-health-list/);
    }
});


test("Kaiju state refresh is deferred and scoped to the affected combatant", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(
        path.resolve(testDirectory, "../src/combat/kaiju-combat-state.ts"),
        "utf8");

    assert.match(source, /function requestKaijuCardRefresh/);
    assert.match(source, /queueMicrotask\(\(\) => \{/);
    assert.match(source, /findRunnerCard\(root, combatantId\)/);
    assert.match(source, /requestKaijuCardRefresh\(root, id\)/);
    assert.match(source, /canEvaluateKaiju\(state\)/);

    assert.doesNotMatch(
        source,
        /querySelectorAll<HTMLElement>\("\[data-card-state='kaiju'\]"\)/);
});

test("condition tracking does not retain obsolete runner turn-state bookkeeping", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(path.resolve(testDirectory, "../src/conditions/condition-tracking-ui.ts"), "utf8");

    assert.doesNotMatch(source, /TurnStateDetail|lastTurnState/);
    assert.doesNotMatch(source, /block-initiative:state/);
    assert.match(source, /runnerConditionEditors/);
});


test("combat runner synchronization delegates to Standard and Kaiju modules", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const coordinator = await readFile(
        path.resolve(testDirectory, "../src/combat-state-ui.ts"),
        "utf8");
    const standardState = await readFile(
        path.resolve(testDirectory, "../src/combat/standard-combat-state.ts"),
        "utf8");
    const kaijuState = await readFile(
        path.resolve(testDirectory, "../src/combat/kaiju-combat-state.ts"),
        "utf8");

    assert.match(coordinator, /function syncRunnerCombatState/);
    assert.match(coordinator, /syncStandardCombatState\(card, combatant, isActive, !chaos\)/);
    assert.match(coordinator, /syncKaijuCombatState\(root, card, combatant, isActive, chaos\)/);
    assert.match(standardState, /export function syncStandardCombatState/);
    assert.match(kaijuState, /export function syncKaijuCombatState/);
    assert.doesNotMatch(coordinator, /function renderHealthRow|function renderKaiju/);
});


test("application orchestrator delegates preview and runner lifecycles to modules", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const app = await readFile(
        path.resolve(testDirectory, "../src/app.ts"),
        "utf8");
    const preview = await readFile(
        path.resolve(testDirectory, "../src/application/initiative-preview.ts"),
        "utf8");
    const runner = await readFile(
        path.resolve(testDirectory, "../src/application/encounter-runner.ts"),
        "utf8");

    assert.match(app, /renderInitiativePreview\(/);
    assert.match(app, /new EncounterRunnerController\(/);
    assert.doesNotMatch(app, /function renderPreview\(/);
    assert.doesNotMatch(app, /function renderRunnerState\(/);
    assert.match(preview, /export function renderInitiativePreview/);
    assert.match(runner, /export class EncounterRunnerController/);
});


test("condition tracking separates state, editor rendering, and lifecycle projection", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const model = await readFile(
        path.resolve(testDirectory, "../src/conditions/condition-model.ts"),
        "utf8");
    const editor = await readFile(
        path.resolve(testDirectory, "../src/conditions/condition-editor.ts"),
        "utf8");
    const tracking = await readFile(
        path.resolve(testDirectory, "../src/conditions/condition-tracking-ui.ts"),
        "utf8");

    assert.match(model, /const trackedConditions = new Map/);
    assert.match(editor, /searchRulesCoreConditions/);
    assert.match(tracking, /registerAfterRender\(\s*"condition-tracking"/);
    assert.doesNotMatch(tracking, /searchRulesCoreConditions/);
    assert.doesNotMatch(tracking, /const trackedConditions = new Map/);
});


test("application bootstrap delegates roster ownership to the roster domain", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const app = await readFile(
        path.resolve(testDirectory, "../src/app.ts"),
        "utf8");
    const roster = await readFile(
        path.resolve(testDirectory, "../src/roster/roster-controller.ts"),
        "utf8");
    const monsters = await readFile(
        path.resolve(testDirectory, "../src/roster/monster-roster.ts"),
        "utf8");

    assert.match(app, /new RosterController\(/);
    assert.match(roster, /export class RosterController/);
    assert.match(monsters, /export class MonsterRosterService/);
    assert.doesNotMatch(app, /function addCombatant\(/);
    assert.doesNotMatch(app, /searchRulesCoreMonsters/);
    assert.doesNotMatch(roster, /searchRulesCoreMonsters/);
});


test("roster core composes monster and tactical-group modules", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const roster = await readFile(
        path.resolve(testDirectory, "../src/roster/roster-controller.ts"),
        "utf8");
    const monsters = await readFile(
        path.resolve(testDirectory, "../src/roster/monster-roster.ts"),
        "utf8");
    const groups = await readFile(
        path.resolve(testDirectory, "../src/roster/tactical-group-roster.ts"),
        "utf8");

    assert.match(roster, /new MonsterRosterService\(/);
    assert.match(roster, /new TacticalGroupRosterService\(/);
    assert.match(monsters, /export class MonsterRosterService/);
    assert.match(groups, /export class TacticalGroupRosterService/);
    assert.doesNotMatch(roster, /private addTacticalGroup\(/);
    assert.doesNotMatch(roster, /private updateGroupSummary\(/);
});


test("application shell keeps guidance compact and secondary controls readable across themes", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const shell = await readFile(
        path.resolve(testDirectory, "../src/application/app-shell.ts"),
        "utf8");
    const mode = await readFile(
        path.resolve(testDirectory, "../src/initiative/initiative-mode.ts"),
        "utf8");

    assert.match(
        shell,
        /<div data-role="initiative-guide"[\s\S]*?<div class="bi-steps">[\s\S]*?data-role="block-rule-copy"/);
    assert.match(shell, /aria-expanded="false" aria-controls="bi-initiative-guide-body">How this tool works<\/button>/);
    assert.match(shell, /<section class="bi-side bi-additional-sides" aria-label="Other sides">/);
    assert.match(
        shell,
        /\.bi-muted\{color:var\(--bs-secondary-color,currentColor\);opacity:1\}/);
    assert.match(
        shell,
        /\.btn-outline-primary\{--bs-btn-color:var\(--bs-link-color,#0d6efd\);--bs-btn-border-color:var\(--bs-link-color,#0d6efd\)\}/);
    assert.match(
        shell,
        /\.btn-outline-secondary\{--bs-btn-color:var\(--bs-secondary-color,#6c757d\);--bs-btn-border-color:var\(--bs-secondary-color,#6c757d\)\}/);
    assert.match(mode, /\[data-role='block-rule-copy'\]/);
    assert.doesNotMatch(mode, /querySelector<HTMLElement>\("header details"\)/);
});


test("initiative roller keeps physical dice as a first-class manual option", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const source = await readFile(path.resolve(testDirectory, "../src/initiative/initiative-roll-ui.ts"), "utf8");
    assert.match(source, /physical dice directly in Initiative/);
    assert.match(source, /change it for this roll, including when using physical dice/);
    assert.doesNotMatch(source, /choose the Emphasis result manually|markManualEmphasisSelection/);
    assert.match(source, /selection\.selected \+ modifier/);
    assert.match(source, /select\.dataset\.manualOverride = "false"/);
    assert.doesNotMatch(source, /readOnly\s*=\s*true/);
});


test("tie adjudication uses drag ordering with keyboard fallback and persistent attention styling", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const preview = await readFile(
        path.resolve(testDirectory, "../src/application/initiative-preview.ts"),
        "utf8");
    const drag = await readFile(
        path.resolve(testDirectory, "../src/initiative/tie-order-drag.ts"),
        "utf8");

    assert.match(preview, /enableTieOrderDrag\(list/);
    assert.match(preview, /bi-adjudication/);
    assert.match(preview, /data-role='tie-adjudication-description'|tieAdjudicationDescription|tie-adjudication-description/);
    assert.doesNotMatch(preview, /\[\["Earlier",\s*-1\],\s*\["Later",\s*1\]\]/);
    assert.match(drag, /dragstart/);
    assert.match(drag, /ArrowUp/);
    assert.match(drag, /ArrowDown/);
    assert.match(drag, /\.bi-adjudication\{/);
    assert.match(drag, /box-shadow:/);
});

test("manual armor class fields are numeric while speed remains descriptive movement text", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const quickStats = await readFile(
        path.resolve(testDirectory, "../src/combatant-quick-stats-ui.ts"),
        "utf8");
    const setup = await readFile(
        path.resolve(testDirectory, "../src/encounter-setup-polish-ui.ts"),
        "utf8");

    assert.match(quickStats, /numberEntryField\("Standard AC", "armor-class"/);
    assert.match(quickStats, /numberEntryField\("Exposed Touch AC", "exposed-touch-armor-class"/);
    assert.match(quickStats, /numberEntryField\("Touch AC", "touch-armor-class"/);
    assert.match(quickStats, /numberEntryField\("Flat-Footed AC", "flat-footed-armor-class"/);
    assert.match(quickStats, /textEntryField\("Speed", "speed", "e\.g\. 30 ft\., fly 60 ft\."/);
    assert.match(setup, /input\.type = "number"/);
    assert.match(setup, /applyNumberLimits\(input, TRACKER_LIMITS\)/);
});


test("Rules Core integration consumes Site-authenticated live native rules and never legacy sources", async () => {
    const testDirectory = path.dirname(fileURLToPath(import.meta.url));
    const client = await readFile(
        path.resolve(testDirectory, "../src/integrations/rules-core/client.ts"),
        "utf8");
    const monsters = await readFile(
        path.resolve(testDirectory, "../src/integrations/rules-core/monsters.ts"),
        "utf8");
    const quickStats = await readFile(
        path.resolve(testDirectory, "../src/combatant-quick-stats-ui.ts"),
        "utf8");

    assert.match(client, /nativeRulesetId = "first-party-001"/);
    assert.match(client, /"\/api\/consumer\/v1\/rulesets"/);
    assert.match(client, /\/api\/consumer\/v1\/rulesets\/\$\{rulesetId\}\/rules/);
    assert.doesNotMatch(client, /\/api\/rules\?entityType=/);
    assert.doesNotMatch(client, /\/api\/private\/rulesets/);
    assert.doesNotMatch(client, /"\/api\/rulesets"/);
    assert.doesNotMatch(client, /\/api\/sources\/entities/);
    assert.doesNotMatch(monsters, /\/api\/sources\/entities/);
    assert.doesNotMatch(quickStats, /\/api\/sources\/entities/);
    assert.doesNotMatch(quickStats, /\/api\/rules\/\$\{/);
    assert.match(quickStats, /loadNativeMonsterCombatStats/);
    assert.match(monsters, /match\.ruleId/);
    assert.match(monsters, /native\.definition/);
    assert.doesNotMatch(monsters, /match\.conceptKey/);
});
