import assert from "node:assert/strict";
import test from "node:test";

import { searchRulesCoreConditions } from "../.test-dist/integrations/rules-core/conditions.js";
import { searchRulesCoreMonsters, loadMonsterTemplate, loadNativeMonsterCombatStats } from "../.test-dist/integrations/rules-core/monsters.js";

import { listStatblockSources } from "../.test-dist/integrations/rules-core/client.js";

const gateway = "/tool-host/registrations/rules-core/api/upstream";
const fingerprint = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const nativeMatch = {
    id: "native:first-party-001:monster.goblin-warrior",
    rulesetId: "first-party-001",
    ruleId: "monster.goblin-warrior",
    displayName: "Goblin Warrior",
    category: "monster",
    fingerprint
};

function mockApi(routes) {
    const requested = [];
    globalThis.fetch = async (url, options) => {
        assert.equal(options.credentials, "same-origin");
        assert.deepEqual(options.headers, { Accept: "application/json" });
        assert.ok(url.startsWith(gateway));
        const path = url.slice(gateway.length);
        requested.push(path);
        const response = routes[path];
        return new Response(JSON.stringify(response?.body ?? { error: "not_found" }), {
            status: response?.status ?? 200,
            headers: { "Content-Type": "application/json" }
        });
    };
    return requested;
}

const discover = {
    "/api/consumer/v1/rulesets": { body: {
        rulesets: [{ id: "first-party-001", capabilities: { read: true, write: false } }]
    } }
};

test("searches native monster category and returns stable native identifiers", async () => {
    const requested = mockApi({
        ...discover,
        "/api/consumer/v1/rulesets/first-party-001/rules?category=monster&q=goblin&limit=8&offset=0": {
            body: { rulesetId: "first-party-001", fingerprint, total: 1, rules: [
                { id: "monster.goblin-warrior", name: "Goblin Warrior", kind: "monster" },
                { id: "condition.poisoned", name: "Poisoned", kind: "condition" }
            ] }
        }
    });
    assert.deepEqual(await searchRulesCoreMonsters(" goblin "), [nativeMatch]);
    assert.deepEqual(requested, [
        "/api/consumer/v1/rulesets",
        "/api/consumer/v1/rulesets/first-party-001/rules?category=monster&q=goblin&limit=8&offset=0"
    ]);
});

test("searches ordinary and leveled native conditions without inventing legacy metadata", async () => {
    mockApi({
        ...discover,
        "/api/consumer/v1/rulesets/first-party-001/rules?category=condition&q=ex&limit=10&offset=0": {
            body: { rulesetId: "first-party-001", fingerprint, total: 0, rules: [] }
        },
        "/api/consumer/v1/rulesets/first-party-001/rules?category=leveled-condition&q=ex&limit=10&offset=0": {
            body: { rulesetId: "first-party-001", fingerprint, total: 1, rules: [
                { id: "condition.exhaustion", name: "Exhaustion", kind: "leveled-condition" }
            ] }
        }
    });
    assert.deepEqual(await searchRulesCoreConditions("ex"), [{
        id: "native:first-party-001:condition.exhaustion",
        rulesetId: "first-party-001", ruleId: "condition.exhaustion",
        displayName: "Exhaustion", category: "leveled-condition", fingerprint
    }]);
});

test("extracts monster combat statistics from the nested native definition", async () => {
    const events = [];
    globalThis.window = { dispatchEvent: event => events.push(event) };
    mockApi({
        "/api/consumer/v1/rulesets/first-party-001/rules/monster.goblin-warrior": {
            body: { rulesetId: "first-party-001", fingerprint, rule: {
                id: "monster.goblin-warrior", name: "Goblin Warrior", kind: "monster",
                definition: {
                    id: "monster.goblin-warrior", name: "Goblin Warrior", kind: "monster",
                    definition: { ac: [15], hp: { average: 10, formula: "3d6" },
                        dex: 15, cr: "1/4", speed: { walk: 30 } }
                }
            } }
        }
    });
    const template = await loadMonsterTemplate(nativeMatch);
    assert.equal(template.name, "Goblin Warrior");
    assert.equal(template.maxHp, 10);
    assert.equal(template.armorClass, "15");
    assert.equal(template.initiativeModifier, 2);
    assert.equal(template.challengeRating, "1/4");
    assert.equal(template.document.hp.average, 10);
    assert.equal(template.browserLink, null);
    assert.equal(events.length, 1);
    assert.equal(events[0].detail.templateId, nativeMatch.id);
});

test("reports a truly unavailable native catalog without accessing private Wiki routes", async () => {
    const requested = mockApi({ "/api/consumer/v1/rulesets": { body: { rulesets: [] } } });
    await assert.rejects(() => searchRulesCoreMonsters("goblin"), /not loaded the selected ruleset/);
    assert.deepEqual(requested, ["/api/consumer/v1/rulesets"]);
});

test("rejects a mismatched native monster detail instead of filling an empty template", async () => {
    mockApi({
        "/api/consumer/v1/rulesets/first-party-001/rules/monster.goblin-warrior": {
            body: { rulesetId: "first-party-001", fingerprint, rule: {
                id: "monster.ogre", name: "Ogre", kind: "monster", definition: {}
            } }
        }
    });
    await assert.rejects(() => loadMonsterTemplate(nativeMatch), /mismatched native monster definition/);
});

test("enforces native API query-length limits before a network request", async () => {
    let calls = 0;
    globalThis.fetch = async () => { calls++; throw Error("Unexpected request"); };
    await assert.rejects(() => searchRulesCoreConditions("z".repeat(201)), /200 characters/);
    assert.equal(calls, 0);
    assert.deepEqual(await searchRulesCoreConditions("z"), []);
});

test("native monster detail rehydration uses the same validated stat-block loader", async () => {
    const requested = mockApi({
        "/api/consumer/v1/rulesets/first-party-001/rules/monster.goblin-warrior": {
            body: { rulesetId: "first-party-001", fingerprint, rule: {
                id: "monster.goblin-warrior", name: "Goblin Warrior", kind: "monster",
                definition: { id: "monster.goblin-warrior", kind: "monster",
                    definition: { ac: [15], hp: { average: 10 }, dex: 15, cr: "1/4" } }
            } }
        }
    });
    assert.equal((await loadNativeMonsterCombatStats(nativeMatch.id)).maxHp, 10);
    assert.deepEqual(requested, ["/api/consumer/v1/rulesets/first-party-001/rules/monster.goblin-warrior"]);
});

test("legacy and malformed template identities do not hit removed APIs", async () => {
    let count = 0;
    globalThis.fetch = async () => { count += 1; throw Error("unexpected network request"); };
    assert.equal(await loadNativeMonsterCombatStats("rule:legacy-concept"), null);
    assert.equal(await loadNativeMonsterCombatStats("source:legacy-entity"), null);
    assert.equal(await loadNativeMonsterCombatStats("native:first-party-001:monster.%2Fbad"), null);
    assert.equal(count, 0);
});

test("accepts a current native detail after the catalog fingerprint changes", async () => {
    mockApi({
        "/api/consumer/v1/rulesets/first-party-001/rules/monster.goblin-warrior": {
            body: { rulesetId: "first-party-001", fingerprint: "b".repeat(64), rule: {
                id: "monster.goblin-warrior", kind: "monster", name: "Goblin Warrior",
                definition: { id: "monster.goblin-warrior", kind: "monster", definition: { hp: 10 } }
            } }
        }
    });
    const template = await loadMonsterTemplate(nativeMatch);
    assert.equal(template.name, "Goblin Warrior");
});

test("accepts concurrently changing catalog versions in condition searches", async () => {
    mockApi({
        ...discover,
        "/api/consumer/v1/rulesets/first-party-001/rules?category=condition&q=ex&limit=10&offset=0": {
            body: { rulesetId: "first-party-001", fingerprint, total: 0, rules: [] }
        },
        "/api/consumer/v1/rulesets/first-party-001/rules?category=leveled-condition&q=ex&limit=10&offset=0": {
            body: { rulesetId: "first-party-001", fingerprint: "b".repeat(64), total: 0, rules: [] }
        }
    });
    assert.deepEqual(await searchRulesCoreConditions("ex"), []);
});

test("returns null for a removed native template but preserves the saved encounter", async () => {
    mockApi({
        "/api/consumer/v1/rulesets/first-party-001/rules/monster.goblin-warrior": {
            status: 404, body: { error: "rule_not_found" }
        }
    });
    assert.equal(await loadNativeMonsterCombatStats(nativeMatch.id), null);
});

test("denies unauthenticated catalog responses rather than silently falling back to public data", async () => {
    const requested = mockApi({
        "/api/consumer/v1/rulesets": { status: 401, body: { error: "invalid_ticket" } }
    });
    await assert.rejects(() => searchRulesCoreMonsters("goblin"), /access is required/);
    assert.deepEqual(requested, ["/api/consumer/v1/rulesets"]);
});

test("scaled selections use the consumer contract and reopen their distinct saved identities", async () => {
    const base = "/api/consumer/v1/rulesets/first-party-001";
    const ruleId = "monster.red-dragon";
    const route = base + "/creature-reference/" + ruleId;
    const envelope = (creatureLevel, hp) => ({
        contractVersion: 1, rulesetId: "first-party-001", fingerprint, ruleId,
        minimumLevel: 1, maximumLevel: 20, selectedPresetId: "adult",
        presets: [{ id: "adult", name: "Adult", totalLevel: 10 }],
        preview: {
            creatureLevel, sizeId:"size.large",
            values: {
                "hit-points.maximum": { status: "resolved", value: hp },
                "ac.normal": { status: "resolved", value: 18 },
                "save.reflex": { status: "resolved", value: 5 },
                "save.dexterity": { status: "resolved", value: 4 },
                "ac.base": { status: "resolved", value: 11 },
                "ac.touch-flat-footed": { status: "resolved", value: 9 }
            },
            naturalAttackAccuracy: [{profileId:"claw",modifier:6}],
            naturalAttackProfiles: [{profileId:"claw",damageDice:[{count:2,faces:6,staticModifier:3,damageTypeId:"slashing"}]}],
            levelAbilities: [{id:"fire-breath",shape:"cone",lengthFeet:30,
                saveId:"reflex",saveDc:14,usageGroupId:"dragon-breath",usesPerEncounter:1,
                damageTypeId:"fire",damageDice:4,damageDieFaces:6,
                control:{name:"Test control",onFailedSave:"Movement slows."}}],
            referenceTraits: [{ name: "Flight", description: "Authored reference." }]
        }
    });
    const requested = mockApi({
        [base + "/rules/" + ruleId]: { body: { rulesetId: "first-party-001", fingerprint,
            rule: { id: ruleId, kind: "monster", name: "Red Dragon", definition: {
                id: ruleId, kind: "monster", definition: { progressionId: "creature-progression.red-dragon" }
            } } } },
        [route + "?fingerprint=" + fingerprint]: { body: envelope(10, 55) },
        [route + "?fingerprint=" + fingerprint + "&level=10&preset=adult"]: { body: envelope(10, 55) },
        [route + "?fingerprint=" + fingerprint + "&level=13&preset=adult"]: { body: envelope(13, 80) },
        [route + "?fingerprint=" + fingerprint + "&level=14&preset=adult"]: { body: envelope(13, 80) }
    });
    globalThis.window = { dispatchEvent() {} };
    const match = {...nativeMatch, id: "native:first-party-001:" + ruleId, ruleId};
    const first = await loadMonsterTemplate(match);
    const second = await loadMonsterTemplate(match, {level:13,preset:"adult"});
    assert.notEqual(first.match.id, second.match.id);
    assert.match(first.match.id, /level=10&preset=adult$/);
    const saved = JSON.parse(JSON.stringify({ combatants: [{templateId:first.match.id},{templateId:second.match.id}] }));
    assert.equal((await loadNativeMonsterCombatStats(saved.combatants[0].templateId)).maxHp, 55);
    const rehydrated = await loadNativeMonsterCombatStats(saved.combatants[1].templateId);
    assert.equal(rehydrated.maxHp, 80);
    assert.equal(rehydrated.armorClass, "18");
    assert.equal(rehydrated.exposedTouchArmorClass, "9");
    assert.equal(rehydrated.abilities.DEX.save, 4);
    assert.deepEqual(rehydrated.attacks, [{
        id: "claw", modifier: 6, summary: "claw +6 to hit · 2d6+3 slashing",
        damage: [{ count: 2, faces: 6, staticModifier: 3, damageTypeId: "slashing" }]
    }]);
    assert.deepEqual(rehydrated.referenceNotes, [
        "Size: Large", "Base AC: 11", "reflex: 5",
        "Fire Breath: 30-ft. cone · DC 14 Reflex · 4d6 Fire · Test control: Movement slows. · 1 per encounter (Dragon Breath pool)",
        "Flight: Authored reference."
    ]);
    await assert.rejects(loadMonsterTemplate(match, {level:14,preset:"adult"}), /mismatched native statblock/);
    assert.ok(requested.includes(route + "?fingerprint=" + fingerprint));
});

test("changing setup scale preserves damage, zero HP, and custom maximums", async () => {
    const { scaledSetupHealth } = await import("../.test-dist/integrations/rules-core/statblock-reference.js");
    assert.deepEqual(scaledSetupHealth(7, 10, 10, 20), { maximum: 20, current: 17 });
    assert.deepEqual(scaledSetupHealth(0, 10, 10, 20), { maximum: 20, current: 0 });
    assert.deepEqual(scaledSetupHealth(2, 10, 10, 4), { maximum: 4, current: 0 });
    assert.equal(scaledSetupHealth(7, 12, 10, 20), null);
});

test("native NPC search and preview use an independent class level and origin", async () => {
    const base = "/api/consumer/v1/rulesets/first-party-001";
    const ruleId = "npc-preset.guard";
    const at = (level, originId) => ({ contractVersion: 1, rulesetId: "first-party-001", fingerprint, ruleId,
        minimumLevel: 1, maximumLevel: 20, result: { level, originId, preview: {
            statblock: { values: { "hit-points.maximum": { status: "resolved", value: level + 5 } } }
        } } });
    mockApi({
        "/api/consumer/v1/rulesets": { body: { rulesets: [{id:"first-party-001", capabilities: {
            read: true, npcReferenceContractVersion: 1
        }}] } },
        [base + "/rules?category=monster&q=guard&limit=8&offset=0"]: { body: {rulesetId:"first-party-001", fingerprint,rules:[]} },
        [base + "/rules?category=originNpcPreset&q=guard&limit=8&offset=0"]: {body: {rulesetId:"first-party-001", fingerprint,
            rules:[{id:ruleId,name:"Guard", kind:"originNpcPreset"}]}},
        [base + "/rules/" + ruleId]: {body: {rulesetId:"first-party-001",fingerprint,
            rule:{id:ruleId,name:"Guard",kind:"originNpcPreset"}}},
        [base + "/npc-reference/" + ruleId + "?fingerprint=" + fingerprint]: {body:at(2,"species.dwarf")},
        [base + "/npc-reference/" + ruleId + "?fingerprint=" + fingerprint + "&level=4&origin=species.elf"]: {body:at(4,"species.elf")}
    });
    globalThis.window = { dispatchEvent() {} };
    const [match] = await searchRulesCoreMonsters("guard");
    assert.equal(match.ruleId, ruleId);
    const defaultNpc = await loadMonsterTemplate(match);
    assert.match(defaultNpc.match.id, /level=2&origin=species.dwarf$/);
    const adjusted = await loadMonsterTemplate(match,{level:4,origin:"species.elf"});
    assert.match(adjusted.match.id, /level=4&origin=species.elf$/);
    assert.equal((await loadNativeMonsterCombatStats(adjusted.match.id)).maxHp, 9);
});

test("shows only readable supported statblock catalogs, in player-facing order", async () => {
    mockApi({ "/api/consumer/v1/rulesets": { body: { rulesets: [
        { id: "fate-condensed", capabilities: { read: true } },
        { id: "dnd-5-5e", capabilities: { read: true } },
        { id: "dnd-5e", capabilities: { read: false } },
        { id: "first-party-001", capabilities: { read: true } }
    ] } } });
    assert.deepEqual(await listStatblockSources(), ["first-party-001", "dnd-5-5e"]);
    await assert.rejects(() => searchRulesCoreMonsters("guard", 8, "dnd-5e"), /not loaded/);
});

test("loads and reopens edition-qualified static SRD records without native projection", async () => {
    for (const [rulesetId, hp] of [["dnd-5e", 11], ["dnd-5-5e", 12]]) {
        globalThis.window = { dispatchEvent: () => true };
        const base = "/api/consumer/v1/rulesets/" + rulesetId;
        const ruleId = "monster.guard";
        const statblock = { id: ruleId, name: "Guard", kind: "monster", ac: [16],
            hp: { average: hp }, cr: "1/8", dex: 12, speed: { walk: 30 } };
        const search = base + "/rules?category=monster&q=guard&limit=8&offset=0";
        const details = base + "/rules/" + ruleId;
        const requested = mockApi({
            "/api/consumer/v1/rulesets": { body: { rulesets: [
                { id: rulesetId, capabilities: { read: true, npcReferenceContractVersion: 1 } }
            ] } },
            [search]: { body: { rulesetId, fingerprint, rules: [statblock] } },
            [details]: { body: { rulesetId, fingerprint, rule: { ...statblock, definition: statblock } } }
        });
        const [match] = await searchRulesCoreMonsters("guard", 8, rulesetId);
        assert.equal(match.id, `native:${rulesetId}:${ruleId}`);
        const template = await loadMonsterTemplate(match);
        assert.equal(template.maxHp, hp);
        assert.equal(template.armorClass, "16");
        assert.equal(template.combatStats.abilities.DEX.save, 1);
        assert.equal(template.challengeRating, "1/8");
        assert.equal(template.reference, undefined);
        assert.equal((await loadNativeMonsterCombatStats(match.id)).maxHp, hp);
        assert.equal(await loadNativeMonsterCombatStats(match.id + "?level=4"), null);
        await assert.rejects(() => loadMonsterTemplate(match, { level: 4 }), /does not support/);
        assert.deepEqual(requested, ["/api/consumer/v1/rulesets", search, details, details]);
    }
});

test("native combatant types use the same fingerprint-pinned consumer route", async () => {
    const {loadProcedure, normalizeProcedure, swarmStrength} = await import("../.test-dist/integrations/rules-core/combatant-procedures.js");
    const root = "/api/consumer/v1/rulesets/first-party-001";
    const creature = "monster.wolf";
    const id = "native:first-party-001:monster.wolf?level=2";
    const envelope = {contractVersion:1,rulesetId:"first-party-001",ruleId:creature,fingerprint};
    const groupAttack = {profileId:"bite",attackBonus:3,damageDice:[{count:2,faces:6,staticModifier:0,damageTypeId:"piercing"}]};
    const requested = mockApi({
        [root+"/rules/"+creature]:{body:{rulesetId:"first-party-001",fingerprint,rule:{id:creature}}},
        [root+"/combatant-reference/"+creature+"?fingerprint="+fingerprint+"&type=advanced&level=2"]:{body:{...envelope,combatantType:"advanced",preview:{status:"partial",advancedComponents:[{id:"wings",functionId:"flight",movementMode:"fly",impairedSpeedPercent:50}]}}},
        [root+"/combatant-reference/"+creature+"?fingerprint="+fingerprint+"&type=swarm&level=2&formation=loose"]:{body:{...envelope,combatantType:"swarm",preview:{status:"preview",maximumHitPoints:14,bloodiedAtHitPoints:6,initiativeModifier:2,movementSpeeds:{walk:40},footprintSizeId:"size.medium",attack:groupAttack},bloodiedAttack:{...groupAttack,damageDice:[{...groupAttack.damageDice[0],count:1}]}}}
    });
    const adv=await loadProcedure(id,"advanced");
    assert.equal(adv.parts[0].id,"wings");
    assert.equal(adv.parts[0].maximum,null,"Core did not establish a component HP pool");
    const s=await loadProcedure(id,"swarm",{formation:"loose"});
    assert.equal(s.swarm.threshold,6,"must not hardcode half HP");
    assert.equal(swarmStrength(s.swarm,7),"full");
    assert.equal(swarmStrength(s.swarm,6),"bloodied");
    assert.equal(swarmStrength(s.swarm,0),"defeated");
    assert.equal(s.swarm.attack.damage[0].count,2);
    assert.equal(s.swarm.bloodiedAttack.damage[0].count,1);
    assert.equal(normalizeProcedure(JSON.parse(JSON.stringify(s))).swarm.threshold,6);
    assert.equal(requested.length,4);
    await assert.rejects(loadProcedure("native:dnd-5e:monster.wolf","swarm"),/native creature/);
});

test("procedure normalization does not turn invalid swarm data into mechanical defaults",async()=>{
    const {normalizeProcedure}=await import("../.test-dist/integrations/rules-core/combatant-procedures.js");
    assert.equal(normalizeProcedure({type:"swarm",swarm:{maximum:10,threshold:10}}).type,"standard");
    const advanced=normalizeProcedure({type:"advanced",parts:[{id:"p",name:"Custom pool",maximum:20,current:7,impaired:true,note:"Custom"}]});
    assert.deepEqual(advanced.parts[0],{id:"p",name:"Custom pool",maximum:20,current:7,impaired:true,note:"Custom"});
});

test("reads source-specific nested SRD condition details", async () => {
    const {loadConditionReference}=await import("../.test-dist/integrations/rules-core/conditions.js");
    const requested=mockApi({
        "/api/consumer/v1/rulesets/dnd-5e/rules/condition.prone": {body:{
            rulesetId:"dnd-5e",
            rule:{id:"condition.prone",kind:"condition",definition:{entries:[{type:"list",items:["First rule.",{name:"Movement",entries:["Second rule."]}]}]}}
        }}
    });
    assert.deepEqual(await loadConditionReference("dnd-5e","condition.prone"),["First rule.","Movement: Second rule."]);
    assert.deepEqual(requested,["/api/consumer/v1/rulesets/dnd-5e/rules/condition.prone"]);
});

test("optional chaos procedure retains the generic Advanced type and component pools", async () => {
    const {normalizeProcedure}=await import("../.test-dist/integrations/rules-core/combatant-procedures.js");
    const input={type:"advanced",profile:"chaos",parts:[{id:"ward",name:"Ward",note:"Independent defense",maximum:12,current:4,impaired:false}]};
    const result=normalizeProcedure(JSON.parse(JSON.stringify(input)));
    assert.equal(result.type,"advanced");
    assert.equal(result.profile,"chaos");
    assert.equal(result.parts[0].current,4);
    assert.equal(normalizeProcedure({...input,profile:"unknown"}).profile,undefined);
    assert.equal(normalizeProcedure({...input,type:"standard"}).profile,undefined);
});
