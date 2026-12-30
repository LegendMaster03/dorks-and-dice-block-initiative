import assert from "node:assert/strict";
import test from "node:test";

import {
    normalizeSavedEncounter
} from "../.test-dist/persistence/encounter-migration.js";

function legacyEncounter(overrides = {}) {
    return {
        version: 1,
        savedAt: "2026-09-21T12:00:00.000Z",
        view: "running",
        campaignId: null,
        groupMode: "average",
        players: [],
        enemyGroups: [],
        kaiju: [],
        otherSides: [],
        preview: null,
        state: null,
        runnerCombat: {},
        rulesCoreLinks: [],
        ...overrides
    };
}

test("v1 encounters migrate to complete v4 defaults", () => {
    const migrated =
        normalizeSavedEncounter(
            legacyEncounter());

    assert.ok(migrated);
    assert.equal(migrated.version, 4);
    assert.equal(migrated.initiativeMode, "block");
    assert.deepEqual(
        migrated.runnerCombat,
        { standard: {}, kaiju: {}, legendary: {} });
    assert.deepEqual(migrated.actedRounds, {});
    assert.deepEqual(migrated.outOfCombat, []);
    assert.deepEqual(
        migrated.reorderRuntime,
        {
            baselineRequest: null,
            baselineOrder: null,
            history: []
        });
});

test("exploitation references and legendary action counts survive normalization", () => {
    const migrated = normalizeSavedEncounter(legacyEncounter({
        runnerCombat: {
            legendary: { ogre: { notes: "Tail attack", maxUses: 3, remainingUses: 1 } },
            kaiju: { titan: { areas: [{ name: "Tail", currentHp: "0", maxHp: "40", targetable: true, exploitationEffect: "Lose tail sweep" }] } }
        }
    }));
    assert.ok(migrated);
    assert.deepEqual(migrated.runnerCombat.legendary.ogre, { notes: "Tail attack", maxUses: 3, remainingUses: 1 });
    assert.equal(migrated.runnerCombat.kaiju.titan.areas[0].exploitationEffect, "Lose tail sweep");
});

test("legacy initiative mode is inferred from saved state", () => {
    const migrated =
        normalizeSavedEncounter(
            legacyEncounter({
                state: {
                    request: {
                        combatants: [],
                        initiativeMode: "standard",
                        tacticalGroupMode: "average",
                        manualOrderOverride: null,
                        advanceCount: 0
                    },
                    response: {
                        round: 1,
                        activeBlockId: null,
                        blocks: [],
                        cyclicMergePending: false,
                        cyclicMergeCompleted: false,
                        lowerCyclicBlockSkippedRoundOne: false,
                        lastAdvance: null
                    }
                }
            }));

    assert.ok(migrated);
    assert.equal(
        migrated.initiativeMode,
        "standard");
});

test("malformed nested combatants reject the save instead of reaching restore", () => {
    const migrated =
        normalizeSavedEncounter(
            legacyEncounter({
                players: [{ name: "Missing ID" }]
            }));

    assert.equal(migrated, null);
});

test("malformed nested turn-state blocks are not passed to restore", () => {
    const migrated =
        normalizeSavedEncounter(
            legacyEncounter({
                state: {
                    request: {
                        combatants: [],
                        initiativeMode: "block",
                        tacticalGroupMode: "average",
                        manualOrderOverride: null,
                        advanceCount: 0
                    },
                    response: {
                        round: 1,
                        activeBlockId: "bad",
                        blocks: [{ id: "bad" }],
                        cyclicMergePending: false,
                        cyclicMergeCompleted: false,
                        lowerCyclicBlockSkippedRoundOne: false,
                        lastAdvance: null
                    }
                }
            }));

    assert.ok(migrated);
    assert.equal(migrated.state, null);
});



test("v2 acted markers and condition links migrate into v4 state", () => {
    const migrated =
        normalizeSavedEncounter({
            ...legacyEncounter(),
            version: 2,
            actedRounds: {
                "monster-1": 4
            },
            players: [{
                id: "monster-1",
                name: "Aster",
                conditions: [{
                    name: "Exhaustion",
                    note: "legacy",
                    href: "/tools/rules-core/conditions/exhaustion"
                }]
            }]
        });

    assert.ok(migrated);
    assert.deepEqual(
        migrated.actedRounds,
        { "monster-1": [4] });
    assert.equal(
        migrated.players[0].conditions[0].browserHref,
        "/tools/rules-core/conditions/exhaustion");
    assert.equal(
        migrated.players[0].conditions[0].origin,
        "rules-core");
});


test("legacy finishing damage is attached to the saved active turn", () => {
    const migrated =
        normalizeSavedEncounter({
            ...legacyEncounter(),
            version: 3,
            runnerCombat: {
                standard: {},
                kaiju: {
                    "kaiju-1": {
                        chaosCurrent: "0",
                        chaosMax: "100",
                        behaviourPhase: "",
                        finishingTarget: "20",
                        finishingDamageThisTurn: "17",
                        finishingDamageByTurn: {},
                        defeatedRound: null,
                        areas: []
                    }
                }
            },
            state: {
                request: {
                    combatants: [{
                        id: "hero-1",
                        name: "Hero",
                        groupId: "players",
                        initiativeTotal: 20,
                        initiativeModifier: null,
                        controllerId: null,
                        tacticalGroupId: null,
                        blockType: "standard"
                    }],
                    initiativeMode: "block",
                    tacticalGroupMode: "average",
                    manualOrderOverride: null,
                    advanceCount: 1
                },
                response: {
                    round: 3,
                    activeBlockId: "block-2",
                    blocks: [{
                        id: "block-2",
                        groupId: "players",
                        blockType: "standard",
                        memberIds: ["hero-1"],
                        memberOrder: ["hero-1"],
                        sourceBlockIds: ["block-2"],
                        isMerged: false
                    }],
                    cyclicMergePending: false,
                    cyclicMergeCompleted: false,
                    lowerCyclicBlockSkippedRoundOne: false,
                    lastAdvance: null
                }
            }
        });

    assert.ok(migrated);
    assert.deepEqual(
        migrated.runnerCombat.kaiju["kaiju-1"]
            .finishingDamageByTurn,
        { "3:hero-1": 17 });
});


test("duplicate combatant ids reject the saved encounter before restore", () => {
    const duplicate = {
        id: "duplicate-id",
        name: "Duplicate"
    };

    const migrated =
        normalizeSavedEncounter(
            legacyEncounter({
                players: [
                    duplicate
                ],
                enemyGroups: [{
                    groupId: "group-1",
                    name: "Enemies",
                    sharedRoll: "",
                    members: [{
                        ...duplicate,
                        name: "Duplicate enemy"
                    }]
                }]
            }));

    assert.equal(migrated, null);
});

test("native condition identity survives save normalization independently of encounter ID", () => {
    const migrated = normalizeSavedEncounter(legacyEncounter({
        version: 4,
        players: [{
            id: "combatant-1",
            name: "Hero",
            conditions: [{
                id: "encounter-condition-1",
                name: "Exhaustion",
                level: 2,
                note: "until rest",
                origin: "rules-core",
                rulesetId: "first-party-001",
                ruleId: "condition.exhaustion"
            }]
        }]
    }));
    assert.ok(migrated);
    const condition = migrated.players[0].conditions[0];
    assert.equal(condition.id, "encounter-condition-1");
    assert.equal(condition.rulesetId, "first-party-001");
    assert.equal(condition.ruleId, "condition.exhaustion");
    assert.equal(condition.level, 2);
    assert.equal(condition.note, "until rest");
});


test("out-of-combat ids survive a save only for actual roster members", () => {
    const save = normalizeSavedEncounter(legacyEncounter({
        version: 4, players: [{id: "p1", name: "Warlock"}],
        enemyGroups: [{groupId:"group",name:"Wolves",members:[{id:"wolf",name:"Wolf"}]}],
        outOfCombat: ["wolf", "missing", "wolf", null]
    }));
    assert.ok(save);
    assert.deepEqual(save.outOfCombat, ["wolf"]);
    assert.equal(save.enemyGroups[0].members[0].id, "wolf");
});

test("advanced optional damage state retains explicit DM overrides and targeting reference", () => {
    const save=normalizeSavedEncounter(legacyEncounter({
        version:4,
        enemyGroups:[{groupId:"g",name:"Enemies",members:[{id:"boss",name:"Boss",blockType:"standard",procedure:{type:"advanced",profile:"chaos",parts:[],swarm:null}}]}],
        runnerCombat:{standard:{},kaiju:{boss:{chaosCurrent:"0",chaosMax:"40",finishingTarget:"20",finishingDamageThisTurn:"0",finishingDamageByTurn:{},defeatedRound:2,rampageOverride:"on",deathThroesOverride:"invalid",defeatedOverride:"off",areas:[{name:"Ward",currentHp:"4",maxHp:"10",targetable:false,targetingReference:"AC 17 while closed",exploitationEffect:"The shield is removed",exploitedOverride:"on"}]}},legendary:{}}
    }));
    assert.equal(save.enemyGroups[0].members[0].procedure.profile,"chaos");
    const state=save.runnerCombat.kaiju.boss;
    assert.equal(state.rampageOverride,"on");
    assert.equal(state.deathThroesOverride,undefined);
    assert.equal(state.defeatedOverride,"off");
    assert.equal(state.areas[0].targetingReference,"AC 17 while closed");
    assert.equal(state.areas[0].targetable,false);
    assert.equal(state.areas[0].exploitedOverride,"on");
});
