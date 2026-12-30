import assert from "node:assert/strict";
import test from "node:test";
import { parseHTML } from "linkedom";

import { collectEncounterCards, getEncounterCardSlot, setEncounterCardDetailHost, mountEncounterCardSlot, mountEncounterCardState, removeEncounterCardState, renderEncounterCard, renderEncounterCardMetrics } from "../.test-dist/encounter-card-renderer.js";
import { sheetDamageDraftKey, writeSheetDamageDraft, takeSheetDamageDraft } from "../.test-dist/sheet-damage-draft.js";
import { initializeHealthControlUi } from "../.test-dist/health-control-ui.js";
import { projectEncounterAttacks, renderEncounterAttack, rollEncounterDamage } from "../.test-dist/encounter-attack-rolls.js";
import { requestEnhancement, shouldEnhanceForAppEvent } from "../.test-dist/render-lifecycle.js";

const { window, document } = parseHTML("<html><head></head><body><div id='tool-root' class='block-initiative-app'></div></body></html>");
const root = document.getElementById("tool-root");
assert.ok(root);

Object.assign(globalThis, {
    window,
    document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLSelectElement: window.HTMLSelectElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    CustomEvent: window.CustomEvent,
    CSS: window.CSS
});

function settle() {
    requestEnhancement();
    return new Promise(resolve => setTimeout(resolve, 5));
}

test("health controls bind by semantic field identity instead of visible labels", async () => {
    root.innerHTML = `
<section data-combat-setup="standard">
  <div class="bi-combat-grid">
    <div class="bi-field" data-combat-field="max-hp">
      <label>Maximum hit points</label>
      <input type="number" data-combat-field="max-hp" value="20">
    </div>
    <div class="bi-field" data-combat-field="current-hp">
      <label>Current hit points</label>
      <input type="number" data-combat-field="current-hp">
    </div>
    <div class="bi-field" data-combat-field="temporary-hp"><label>Temporary HP</label><input type="number" data-combat-field="temporary-hp"></div>
  </div>
</section>`;

    initializeHealthControlUi();
    await settle();

    const summary = root.querySelector("[data-role='hp-summary']");
    assert.ok(summary, "expected compact HP editor");
    assert.equal(summary.textContent, "20 / 20");

    const current = root.querySelector("input[data-combat-field='current-hp']");
    assert.ok(current);
    assert.equal(current.value, "20");
});

test("encounter card renderer owns canonical slot order and replacement", () => {
    const card = document.createElement("article");
    card.className = "bi-runner-member";

    const quickStats = document.createElement("section");
    const context = document.createElement("div");
    const identity = document.createElement("div");
    const metrics = document.createElement("div");
    const acted = document.createElement("label");
    const initiative = document.createElement("div");

    mountEncounterCardSlot(card, "quick-stats", quickStats);
    mountEncounterCardSlot(card, "context", context);
    mountEncounterCardSlot(card, "identity", identity);
    mountEncounterCardSlot(card, "metrics", metrics);
    mountEncounterCardSlot(card, "acted", acted);
    mountEncounterCardSlot(card, "initiative", initiative);

    assert.deepEqual(
        Array.from(card.children).map(element => element.dataset.cardSlot),
        ["identity", "initiative", "acted", "context", "metrics", "quick-stats"]
    );

    const replacement = document.createElement("section");
    mountEncounterCardSlot(card, "quick-stats", replacement);
    assert.equal(card.querySelectorAll(":scope > [data-card-slot='quick-stats']").length, 1);
    assert.equal(card.querySelector(":scope > [data-card-slot='quick-stats']"), replacement);
});


test("encounter card renderer reuses stateful cards across block rebuilds", () => {
    const stack = document.createElement("div");
    const first = renderEncounterCard(undefined, { id: "alpha", name: "Alpha", meta: [] });
    const hpEditor = document.createElement("div");
    hpEditor.className = "bi-hp-editor";
    const state = document.createElement("section");
    state.append(hpEditor);
    mountEncounterCardSlot(first, "state", state);
    stack.append(first);

    const reusable = collectEncounterCards(stack);
    stack.replaceChildren();

    const rebuilt = renderEncounterCard(reusable.get("alpha"), {
        id: "alpha",
        name: "Alpha renamed",
        meta: ["Enemy"]
    });
    stack.append(rebuilt);

    assert.equal(rebuilt, first);
    assert.equal(rebuilt.querySelector(".bi-hp-editor"), hpEditor);
    assert.equal(rebuilt.querySelector("[data-card-slot='identity'] strong")?.textContent, "Alpha renamed");
});


test("encounter card renderer owns keyed combat state within the state slot", () => {
    const card = renderEncounterCard(undefined, { id: "alpha", name: "Alpha", meta: [] });
    const firstHealth = document.createElement("article");
    const replacementHealth = document.createElement("article");
    const kaiju = document.createElement("section");

    mountEncounterCardState(card, "health", firstHealth);
    mountEncounterCardState(card, "kaiju", kaiju);
    mountEncounterCardState(card, "health", replacementHealth);

    const state = card.querySelector("[data-card-slot='state']");
    assert.ok(state);
    assert.equal(state.querySelectorAll(":scope > [data-card-state='health']").length, 1);
    assert.equal(state.querySelector(":scope > [data-card-state='health']"), replacementHealth);
    assert.equal(state.querySelector(":scope > [data-card-state='kaiju']"), kaiju);

    removeEncounterCardState(card, "health");
    assert.equal(state.querySelector("[data-card-state='health']"), null);
    assert.equal(state.querySelector("[data-card-state='kaiju']"), kaiju);
});


test("encounter card renderer owns AC speed and HP metric composition", () => {
    const card = renderEncounterCard(undefined, { id: "alpha", name: "Alpha", meta: [] });
    const healthRow = document.createElement("article");
    healthRow.className = "bi-health-row";
    const editor = document.createElement("div");
    editor.className = "bi-hp-editor";
    healthRow.append(editor);
    mountEncounterCardState(card, "health", healthRow);

    renderEncounterCardMetrics(card, {
        speed: "30 ft.",
        armorClass: "17",
        touchArmorClass: "13",
        flatFootedArmorClass: "15"
    });

    const metrics = card.querySelector("[data-card-slot='metrics']");
    assert.ok(metrics);
    assert.equal(metrics.querySelector("[data-stat='ac'] strong")?.textContent, "17");
    assert.equal(metrics.querySelector("[data-stat='touch-ac'] strong")?.textContent, "13");
    assert.equal(metrics.querySelector("[data-stat='flat-footed-ac'] strong")?.textContent, "15");
    assert.match(metrics.textContent ?? "", /Speed 30 ft\./);
    assert.equal(metrics.querySelector(".bi-hp-editor"), editor);
    assert.equal(healthRow.hidden, true);
});


test("encounter card renderer drops card-owned HP when health tracking is removed", () => {
    const card = renderEncounterCard(undefined, { id: "alpha", name: "Alpha", meta: [] });
    const healthRow = document.createElement("article");
    const editor = document.createElement("div");
    editor.className = "bi-hp-editor";
    healthRow.append(editor);
    mountEncounterCardState(card, "health", healthRow);

    renderEncounterCardMetrics(card, { speed: null, armorClass: "17" });
    assert.equal(card.querySelector(".bi-hp-editor"), editor);

    removeEncounterCardState(card, "health");
    renderEncounterCardMetrics(card, { speed: null, armorClass: "17" });

    assert.equal(card.querySelector(".bi-hp-editor"), null);
    assert.equal(card.querySelector(".bi-card-secondary-health"), null);
    assert.equal(card.querySelector("[data-stat='ac'] strong")?.textContent, "17");
});

test("compact HP damage can enter negative hit points", async () => {
    root.innerHTML = `
<section data-combat-setup="standard">
  <div class="bi-combat-grid">
    <div class="bi-field" data-combat-field="max-hp">
      <label>Max HP</label>
      <input type="number" data-combat-field="max-hp" value="10">
    </div>
    <div class="bi-field" data-combat-field="current-hp">
      <label>Current HP</label>
      <input type="number" data-combat-field="current-hp" value="2">
    </div>
    <div class="bi-field" data-combat-field="temporary-hp"><label>Temporary HP</label><input type="number" data-combat-field="temporary-hp"></div>
  </div>
</section>`;

    await settle();

    const editor = root.querySelector(".bi-hp-editor");
    assert.ok(editor);

    const amount = editor.querySelector("input[title='Amount to add to or subtract from current HP']");
    assert.ok(amount);
    amount.value = "5";

    const subtract = Array.from(editor.querySelectorAll("button"))
        .find(button => button.getAttribute("aria-label") === "Subtract HP modifier");
    assert.ok(subtract);
    subtract.click();

    const current = root.querySelector("input[data-combat-field='current-hp']");
    assert.equal(current.value, "-3");
    current.value = "8";
    const buffer = root.querySelector("input[data-combat-field='temporary-hp']");
    buffer.value = "6";
    buffer.dispatchEvent(new Event("input", {bubbles:true}));
    assert.equal(editor.querySelector("[data-role='hp-summary']").textContent, "8 / 10 +6 temp");
    amount.value = "4";
    subtract.click();
    assert.equal(current.value, "8");
    assert.equal(buffer.value, "2");
    amount.value = "5";
    subtract.click();
    assert.equal(current.value, "5");
    assert.equal(buffer.value, "0");
    amount.value = "99";
    editor.querySelector('[aria-label="Add HP modifier"]').click();
    assert.equal(current.value, "10");
    assert.equal(buffer.value, "0");
});



test("health and kaiju editors own their transient events without full enhancement", () => {
    const container = document.createElement("div");
    container.innerHTML = `
      <div class="bi-hp-editor">
        <button class="bi-hp-summary" type="button">HP</button>
        <div class="bi-hp-popover"><input type="number"></div>
      </div>
      <div class="bi-kaiju-pool-editor"><input type="number"></div>
      <div class="bi-condition-picker"><input></div>
      <div class="bi-condition-menu"><input></div>
      <input data-role="roster-field">`;
    root.append(container);

    for (const selector of [
        ".bi-hp-summary", ".bi-hp-popover input",
        ".bi-kaiju-pool-editor input", ".bi-condition-picker input",
        ".bi-condition-menu input"
    ]) {
        const element = container.querySelector(selector);
        assert.ok(element);
        let shouldEnhance = null;
        element.addEventListener("input", event => {
            shouldEnhance = shouldEnhanceForAppEvent(event);
        }, { once: true });
        element.dispatchEvent(new window.Event("input", { bubbles: true }));
        assert.equal(shouldEnhance, false, selector);
    }

    const ordinary = container.querySelector("[data-role='roster-field']");
    assert.ok(ordinary);
    let ordinaryEnhancement = null;
    ordinary.addEventListener("input", event => {
        ordinaryEnhancement = shouldEnhanceForAppEvent(event);
    }, { once: true });
    ordinary.dispatchEvent(new window.Event("input", { bubbles: true }));
    assert.equal(ordinaryEnhancement, true);
    container.remove();
});

test("already-ordered card slots are never reattached on a subsequent render", () => {
    const card = document.createElement("article");
    card.className = "bi-runner-member";
    const identity = document.createElement("div");
    const metrics = document.createElement("div");
    const health = document.createElement("input");
    health.type = "number";
    metrics.append(health);
    mountEncounterCardSlot(card, "identity", identity);
    mountEncounterCardSlot(card, "metrics", metrics);
    root.append(card);

    let appends = 0;
    const append = card.append.bind(card);
    card.append = (...nodes) => {
        appends += 1;
        return append(...nodes);
    };
    mountEncounterCardSlot(card, "metrics", metrics);
    mountEncounterCardSlot(card, "identity", identity);
    assert.equal(appends, 0, "re-render must not detach a focused metric input");
    assert.equal(health.parentElement, metrics);
    card.remove();
});

test("native Bite has separate labeled attack and damage rolls without changing HP", () => {
    const dice = { count: 1, faces: 6, staticModifier: 2, damageTypeId: "piercing" };
    const [attack] = projectEncounterAttacks([{ profileId: "bite", modifier: 3 }],
        [{ profileId: "bite", damageDice: [dice] }]);
    const card = renderEncounterAttack(document, attack);
    const attackButton = card.querySelector('[aria-label="Roll bite attack"]');
    const damageButton = card.querySelector('[aria-label="Roll bite damage"]');
    const result = card.querySelector('[role="status"]');
    assert.match(card.textContent, /bite \+3 to hit · 1d6\+2 piercing/);
    assert.deepEqual([...card.querySelectorAll("option")].map(option => option.value),
        ["normal", "advantage", "disadvantage", "emphasis"]);
    attackButton.click();
    assert.match(result.textContent, /bite: d20 \d+ \+3 = \d+/);
    damageButton.click();
    assert.match(result.textContent, /bite: \[[1-6]\] \+2 = [3-8] piercing/);
    assert.equal(rollEncounterDamage([dice, {count: 0, faces: 0, staticModifier: 3, damageTypeId: "poison"}], () => 4),
        "[4] +2 = 6 piercing · 3 poison");
});

test("absent, ambiguous, and invalid attack facts do not produce guessed rolls", () => {
    const dice = { count: 1, faces: 6, staticModifier: 0, damageTypeId: "piercing" };
    const [attack] = projectEncounterAttacks([{ profileId: "bite", modifier: 0 }], [{
        profileId: "bite", damageDice: [dice, { ...dice, faces: 0 }]
    }]);
    const card = renderEncounterAttack(document, attack);
    assert.match(card.textContent, /\+0 to hit/);
    assert.ok(card.querySelector('[aria-label="Roll bite attack"]'));
    assert.equal(card.querySelector('[aria-label="Roll bite damage"]'), null);
    assert.equal(projectEncounterAttacks([{ profileId: "bite" }, { profileId: "bite" }], []).length, 0);
    const [unverified] = projectEncounterAttacks([{ profileId: "bite" }], []);
    assert.equal(renderEncounterAttack(document, unverified).querySelector("button"), null);
});

test("the target receives a staged typed roll, and only subtract changes its HP", async () => {
    const fields = id => `<article class="bi-health-row" data-combatant-id="${id}"><div class="bi-combat-controls">
      <div class="bi-field" data-combat-field="current-hp"><label>Current HP</label><input type="number" data-combat-field="current-hp" value="11"></div>
      <div class="bi-field" data-combat-field="max-hp"><label>Max HP</label><input type="number" data-combat-field="max-hp" value="11"></div>
      <div class="bi-field" data-combat-field="temporary-hp"><label>Temporary HP</label><input type="number" data-combat-field="temporary-hp"></div>
    </div></article>`;
    root.innerHTML = fields("wolf") + fields("other");
    window.localStorage = new Map();
    const store = window.localStorage;
    store.getItem = key => store.get(key) ?? null;
    store.setItem = (key, v) => store.set(key, v);
    store.removeItem = key => store.delete(key);
    const now = Date.now();
    const draft = {version:1,action:"Eldritch Blast",option:"Per beam",type:"force",total:6,createdAt:now};
    assert.equal(writeSheetDamageDraft(store, draft, now), true);
    await settle();
    const wolf = root.querySelector('[data-combatant-id="wolf"]');
    const other = root.querySelector('[data-combatant-id="other"]');
    const amount = wolf.querySelector(".bi-hp-adjust input");
    amount.setCustomValidity = () => {};
    [...wolf.querySelectorAll("button")].find(button => button.textContent === "Use Sheet damage").click();
    assert.equal(wolf.querySelector("[data-role='hp-summary']").textContent, "11 / 11");
    assert.equal(amount.value, "6");
    assert.match(wolf.querySelector("[role='status']").textContent, /Eldritch Blast · Per beam: 6 force/);
    assert.equal(takeSheetDamageDraft(store, now), null, "the imported draft is no longer available");
    amount.value = "3";
    wolf.querySelector('[aria-label="Subtract HP modifier"]').click();
    assert.equal(wolf.querySelector("[data-role='hp-summary']").textContent, "8 / 11");
    assert.equal(other.querySelector("[data-role='hp-summary']").textContent, "11 / 11");
    assert.equal(amount.value, "");
    wolf.querySelector('[aria-label="Subtract HP modifier"]').click();
    assert.equal(wolf.querySelector("[data-role='hp-summary']").textContent, "8 / 11");
    assert.equal(writeSheetDamageDraft(store, {...draft,total:-1}, now), false);
    assert.equal(writeSheetDamageDraft(store, draft, now), true);
    assert.equal(takeSheetDamageDraft(store, now + 300000), null, "old drafts expire");
    store.setItem(sheetDamageDraftKey, "not json");
    assert.equal(takeSheetDamageDraft(store, now), null);
});


test("a native multi-part attack can explicitly send typed results without rolling again", async () => {
    const {encounterDamageDraftKey,takeEncounterDamageDraft,writeEncounterDamageDraft} = await import("../.test-dist/encounter-damage-draft.js");
    const data = new Map();
    window.localStorage = {getItem:key=>data.get(key) ?? null,setItem:(k,v)=>data.set(k,v),removeItem:key=>data.delete(key)};
    const attack = {id:"bite", modifier:3, summary:"bite",damage:[
        {count:1,faces:6,staticModifier:2,damageTypeId:"piercing"},
        {count:0,faces:0,staticModifier:3,damageTypeId:"poison"}
    ]};
    const card = renderEncounterAttack(document,attack,"Wolf");
    const roll = card.querySelector('[aria-label="Roll bite damage"]');
    const send = card.querySelector('[aria-label="Send bite damage to Sheet"]');
    assert.equal(send.disabled,true);
    roll.click();
    const display = card.querySelector('[role="status"]').textContent;
    assert.equal(data.has(encounterDamageDraftKey),false);
    assert.equal(send.disabled,false);
    send.click();
    const draft = takeEncounterDamageDraft(window.localStorage,Date.now());
    assert.deepEqual(draft.parts,[
        {type:"piercing",total:Number(display.match(/= (\d+) piercing/)[1])},
        {type:"poison",total:3}
    ]);
    assert.equal(draft.action,"Wolf · bite");
    assert.equal(card.querySelector('[role="status"]').textContent,display);
    assert.equal(takeEncounterDamageDraft(window.localStorage,Date.now()),null);
    assert.ok(writeEncounterDamageDraft(window.localStorage,draft,Date.now()));
    assert.equal(takeEncounterDamageDraft(window.localStorage,draft.createdAt+300000),null);
    assert.equal(writeEncounterDamageDraft(window.localStorage,{...draft,parts:[{type:"poison",total:-1}]},Date.now()),false);
});


test("inspector hosts the selected card's actual state and stats without duplicating controls", () => {
    const card = renderEncounterCard(undefined, { id: "one", name: "Mira", meta: [] });
    const stats = document.createElement("section");
    const state = document.createElement("section");
    const healthRow = document.createElement("article");
    const hp = document.createElement("div");
    hp.className = "bi-hp-editor";
    healthRow.append(hp);
    mountEncounterCardSlot(card, "quick-stats", stats);
    mountEncounterCardState(card, "health", healthRow);
    const host = document.createElement("div");
    setEncounterCardDetailHost(card, host);
    assert.equal(getEncounterCardSlot(card, "quick-stats"), stats);
    assert.equal(stats.parentElement, host);
    assert.equal(getEncounterCardSlot(card, "state")?.parentElement, host);
    renderEncounterCardMetrics(card, {
        speed: "30 ft.", armorClass: "16", touchArmorClass: "12",
        flatFootedArmorClass: "14", exposedTouchArmorClass: "10"
    });
    // The editor remains inline for fast adjustment; the rest of the
    // selected state lives in its inspector, even after a new render.
    assert.equal(card.querySelector(".bi-hp-editor"), hp);
    assert.equal(host.querySelector(".bi-hp-editor"), null);
    assert.equal(card.querySelector("[data-stat='exposed-touch-ac'] strong")?.textContent, "10");
    const replacement = document.createElement("section");
    mountEncounterCardSlot(card, "quick-stats", replacement);
    assert.equal(host.querySelectorAll("[data-card-slot='quick-stats']").length, 1);
    assert.equal(getEncounterCardSlot(card, "quick-stats"), replacement);
    setEncounterCardDetailHost(card, null);
    assert.equal(host.childElementCount, 0);
    assert.equal(replacement.parentElement, card);
    assert.equal(card.querySelector(".bi-hp-editor"), hp);
    removeEncounterCardState(card, "health");
    assert.equal(getEncounterCardSlot(card, "state"), null);
});
