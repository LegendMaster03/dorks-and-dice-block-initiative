import assert from "node:assert/strict";
import test from "node:test";

import {
    addCondition,
    conditionLabel,
    conditionsFor,
    pruneConditions,
    updateConditionLevel,
    updateConditionNote
} from "../.test-dist/conditions/condition-model.js";

test("conditions expose structured levels without losing notes", () => {
    addCondition("monster-1", {
        id: "condition-1",
        name: "Exhaustion",
        level: null,
        note: "until long rest",
        browserLink: null,
        browserHref: null,
        origin: "manual"
    });

    updateConditionLevel(
        "monster-1",
        "condition-1",
        2);
    updateConditionNote(
        "monster-1",
        "condition-1",
        "until long rest");

    const [condition] =
        conditionsFor("monster-1");
    assert.equal(condition.level, 2);
    assert.equal(
        conditionLabel(condition),
        "Exhaustion · Level 2 · until long rest");
});

test("condition pruning removes only combatants no longer in the encounter", () => {
    addCondition("monster-2", {
        id: "condition-2",
        name: "Custom state",
        level: 3,
        note: "",
        browserLink: null,
        browserHref: null,
        origin: "manual"
    });

    pruneConditions(
        new Set(["monster-1"]));

    assert.equal(
        conditionsFor("monster-2").length,
        0);
    assert.equal(
        conditionsFor("monster-1").length,
        1);
});

test("generic combat follow-ups retain separate damage instances and due round timing", async () => {
    const {createFollowUp,readFollowUps,recordFollowUpDamage,resolveFollowUp,followUpDue,
        normalizeFollowUps,restoreFollowUps,pruneFollowUps}=await import("../.test-dist/combat/combat-follow-ups.js");
    restoreFollowUps([]);
    const watcher={id:"check",combatantId:"caster",text:"Check maintained effect after damage",timing:"damage",round:1,damage:[]};
    const delayed={id:"delay",combatantId:"target",text:"Resolve delayed effect",timing:"turn-start",round:2,damage:[]};
    createFollowUp(watcher);createFollowUp(delayed);
    recordFollowUpDamage("caster",7);recordFollowUpDamage("caster",19);
    assert.deepEqual(readFollowUps()[0].damage,[7,19]);
    assert.equal(followUpDue(readFollowUps()[0],1,0,0),true);
    assert.equal(followUpDue(delayed,1,4,3),false);
    assert.equal(followUpDue(delayed,2,2,3),false);
    assert.equal(followUpDue(delayed,2,3,3),true);
    restoreFollowUps(normalizeFollowUps(readFollowUps(),["caster","target"]));
    resolveFollowUp("check");assert.deepEqual(readFollowUps()[0].damage,[19]);
    resolveFollowUp("check");assert.equal(followUpDue(readFollowUps()[0],2,0,0),false);
    pruneFollowUps(new Set(["target"]));assert.deepEqual(readFollowUps(),[delayed]);
    restoreFollowUps([]);
});
