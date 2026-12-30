import assert from "node:assert/strict";
import test from "node:test";

import { defenseRows, mergeMonsterCombatStats } from "../.test-dist/encounter-card-model.js";
import { projectMonsterCombatStats } from "../.test-dist/roster/monster-combat-stats.js";

test("projects 5e-style combat card stats", () => {
    const stats = projectMonsterCombatStats({
        ac: [{ ac: 19 }],
        hp: { average: 256, formula: "19d12 + 133" },
        speed: { walk: 40, fly: 80 },
        initiative: { bonus: "+5" },
        str: 27,
        dex: 10,
        con: 25,
        int: 16,
        wis: 13,
        cha: 21,
        save: { dex: "+6", wis: "+8" },
        vulnerable: ["cold"],
        resist: [{ resist: ["fire", "lightning"], note: "while bloodied" }],
        immune: ["poison"],
        conditionImmune: ["charmed", "frightened"]
    }, "D&D 5.5e / 2024");

    assert.equal(stats.armorClass, "19");
    assert.equal(stats.maxHp, 256);
    assert.equal(stats.speed, "40 ft., Fly 80 ft.");
    assert.equal(stats.initiativeModifier, 5);
    assert.deepEqual(stats.abilities.STR, { score: 27, modifier: 8, save: 8 });
    assert.deepEqual(stats.abilities.DEX, { score: 10, modifier: 0, save: 6 });
    assert.equal(stats.vulnerabilities, "cold");
    assert.equal(stats.resistances, "fire, lightning while bloodied");
    assert.equal(stats.immunities, "poison");
    assert.equal(stats.conditionImmunities, "charmed, frightened");
    assert.deepEqual(defenseRows(stats), [
        { label: "Vulnerable", value: "cold" },
        { label: "Resistant", value: "fire, lightning while bloodied" },
        { label: "Immune", value: "poison" },
        { label: "Condition Immune", value: "charmed, frightened" }
    ]);
});

test("reads normalized defense aliases from nested combat data", () => {
    const stats = projectMonsterCombatStats({
        defenses: {
            damage_vulnerabilities: ["radiant"],
            damage_resistances: ["fire", "cold"],
            damage_immunities: ["poison"],
            condition_immunities: ["charmed", "frightened"]
        }
    }, "D&D 5.5e / 2024");

    assert.equal(stats.vulnerabilities, "radiant");
    assert.equal(stats.resistances, "fire, cold");
    assert.equal(stats.immunities, "poison");
    assert.equal(stats.conditionImmunities, "charmed, frightened");
});

test("keeps 3.x damage reduction separate and does not invent ability saves", () => {
    const stats = projectMonsterCombatStats({
        body: [
            "Armor Class: 25, touch 9, flat-footed 25",
            "Hit Dice: 10d10+30 (85 hp)",
            "Initiative: +0",
            "Speed: 40 ft.",
            "Str 28 Dex 11 Con 16 Int 10 Wis 11 Cha 10",
            "Damage Reduction: 10/adamantine",
            "Resistances: fire 10",
            "Immunities: poison",
            "Vulnerabilities: cold"
        ].join("\n")
    }, "D&D 3.5e");

    assert.equal(stats.armorClass, "25");
    assert.equal(stats.touchArmorClass, "9");
    assert.equal(stats.flatFootedArmorClass, "25");
    assert.equal(stats.maxHp, 85);
    assert.equal(stats.speed, "40 ft.");
    assert.equal(stats.initiativeModifier, 0);
    assert.deepEqual(stats.abilities.STR, { score: 28, modifier: 9, save: null });
    assert.equal(stats.damageReduction, "10/adamantine");
    assert.equal(stats.resistances, "fire 10");
    assert.equal(stats.immunities, "poison");
    assert.equal(stats.vulnerabilities, "cold");
    assert.deepEqual(defenseRows(stats), [
        { label: "Vulnerable", value: "cold" },
        { label: "Resistant", value: "fire 10" },
        { label: "Immune", value: "poison" },
        { label: "Damage Reduction", value: "10/adamantine" }
    ]);
});

test("manual defense values reach the encounter-card defense rows", () => {
    const manual = {
        ...projectMonsterCombatStats({}, "Manual"),
        vulnerabilities: "radiant",
        resistances: "fire 5",
        immunities: "poison",
        conditionImmunities: "charmed",
        damageReduction: "5/silver"
    };

    assert.deepEqual(defenseRows(manual), [
        { label: "Vulnerable", value: "radiant" },
        { label: "Resistant", value: "fire 5" },
        { label: "Immune", value: "poison" },
        { label: "Condition Immune", value: "charmed" },
        { label: "Damage Reduction", value: "5/silver" }
    ]);
});

test("manual defense overrides preserve linked Rules Core defenses that were not overridden", () => {
    const linked = projectMonsterCombatStats({
        vulnerable: ["cold"],
        resist: ["fire"],
        immune: ["poison"],
        conditionImmune: ["frightened"]
    }, "D&D 5.5e / 2024");
    const manual = {
        ...projectMonsterCombatStats({}, "Manual"),
        resistances: "lightning",
        damageReduction: "5/silver"
    };

    const merged = mergeMonsterCombatStats(linked, manual);
    assert.deepEqual(defenseRows(merged), [
        { label: "Vulnerable", value: "cold" },
        { label: "Resistant", value: "lightning" },
        { label: "Immune", value: "poison" },
        { label: "Condition Immune", value: "frightened" },
        { label: "Damage Reduction", value: "5/silver" }
    ]);
});

test("extracts 3.5e goblin HP, initiative, and speed without swallowing descriptive text", () => {
    const stats = projectMonsterCombatStats({
        body: [
            "Armor Class: 15, touch 12, flat-footed 13",
            "Hit Dice: 1d8+1 (5 hp)",
            "Initiative: +1",
            "Speed is 30 feet. —Darkvision out to 60 feet. — +4 racial bonus on Move Silently and Ride checks. —Automatic Languages: Common, Goblin. Bonus Languages: Draconic, Elven, Giant, Gnoll, Orc. —Favored Class: Rogue.",
            "The goblin warrior presented here had the following ability scores before racial adjustments: Str 13 Dex 11 Con 12 Int 10 Wis 9 Cha 8"
        ].join("\n")
    }, "D&D 3.5e");

    assert.equal(stats.armorClass, "15");
    assert.equal(stats.touchArmorClass, "12");
    assert.equal(stats.flatFootedArmorClass, "13");
    assert.equal(stats.maxHp, 5);
    assert.equal(stats.initiativeModifier, 1);
    assert.equal(stats.speed, "30 feet");
    assert.deepEqual(stats.abilities.STR, { score: 13, modifier: 1, save: null });
    assert.deepEqual(stats.abilities.DEX, { score: 11, modifier: 0, save: null });
});

test("native initiative proficiency uses the documented CR-based scale", () => {
    const spy = projectMonsterCombatStats({
        dex: 15, cr: "1", initiative: { proficiency: 1 }
    });
    const treant = projectMonsterCombatStats({
        dex: 8, cr: "9", initiative: { proficiency: 1 }
    });
    const dragon = projectMonsterCombatStats({
        dex: 10, cr: { cr: "24", xpLair: 75000 }, initiative: { proficiency: 2 }
    });
    assert.equal(spy.initiativeModifier, 4); // +2 Dexterity +2 proficiency
    assert.equal(treant.initiativeModifier, 3); // -1 Dexterity +4 proficiency
    assert.equal(dragon.initiativeModifier, 14); // +0 Dexterity +2 × +7 proficiency
});

test("explicit initiative takes precedence and invalid CR does not create bonuses", () => {
    const explicit = projectMonsterCombatStats({
        dex: 16, cr: "10", initiative: { bonus: 9, proficiency: 1 }
    });
    const invalid = projectMonsterCombatStats({
        dex: 16, cr: "unknown", initiative: { proficiency: 2 }
    });
    const fractional = projectMonsterCombatStats({
        dex: 14, cr: "1/4", initiative: { proficiency: 1 }
    });
    assert.equal(explicit.initiativeModifier, 9);
    assert.equal(invalid.initiativeModifier, 3);
    assert.equal(fractional.initiativeModifier, 4);
});

test("projects imported combat actions, spell allowances, and dice without native-only profiles", () => {
    const stats = projectMonsterCombatStats({
        ac: [12], dex: 13, size: ["M"], type: "humanoid",
        action: [
            { name: "Bolt", entries: ["{@hit 4} to hit, {@damage 2d6 + 2} force damage."] },
            { name: "Burst {@recharge 5}", entries: ["{@damage 3d6} fire damage."] },
            { name: "Cry (2/Day)", entries: ["Each target makes a save."] }
        ],
        legendaryActions: 2,
        legendary: [{ name: "Move", entries: ["Move up to its speed."] }],
        spellcasting: [{ name: "Spellcasting", spells: {"1": {slots: 4, spells: ["{@spell Command|SRD}"]}} }]
    }, "5e", "dnd-5e");
    assert.equal(stats.armorClass, "12");
    assert.equal(stats.touchArmorClass, null);
    assert.equal(stats.nativeSaves, undefined);
    assert.equal(stats.abilities.DEX.save, 1);
    const action = stats.referenceSections.find(s => s.title === "Actions");
    assert.deepEqual(action.entries[0].rolls.map(r=>r.label), ["+4 to hit", "2d6+2"]);
    assert.equal(action.entries[1].rolls[0].label, "Recharge d6");
    assert.ok(stats.referencePools.some(p=>p.name==="Cry"&&p.maximum===2));
    assert.ok(stats.referencePools.some(p=>p.name==="Legendary actions"&&p.maximum===2));
    assert.ok(stats.referencePools.some(p=>p.name==="Level 1 spell slots"&&p.maximum===4));
    assert.equal(stats.referenceSections.find(s=>s.title==="Spellcasting").entries[0].links[0].rulesetId,"dnd-5e");
});

test("manual encounter data overrides one source entry without modifying the catalog", () => {
    const base = projectMonsterCombatStats({ int: 10, save:{int:"+2"}, ac:[12,{ac:15,condition:"with shield"}],
        trait:[{name:"Unusual trait",entries:["Original"]},{name:"Unaffected",entries:["Retain"]}] }, "5e");
    const local = projectMonsterCombatStats({int:16}, "");
    local.abilities.INT.save = null;
    local.manualReferences=[{id:"local-a",section:"Traits",name:"Unusual trait",text:"Encounter variation",
        modifier:"5",formula:"2d6+3",maximum:"3",recovery:"day",hide:false}];
    local.encounterNotes="DM note";
    const merged=mergeMonsterCombatStats(base,local);
    assert.equal(merged.abilities.INT.save,5);
    const traits=merged.referenceSections.find(s=>s.title==="Traits").entries;
    assert.equal(traits[0].text,"Encounter variation");
    assert.equal(traits[0].rolls[1].label,"2d6+3");
    assert.equal(traits[1].text,"Retain");
    assert.equal(base.referenceSections.find(s=>s.title==="Traits").entries[0].text,"Original");
    assert.equal(merged.referencePools[0].maximum,3);
    assert.equal(merged.referenceSections[0].title,"Encounter notes");
    assert.ok(merged.referenceSections.find(s=>s.title==="Creature reference").entries.some(e=>e.text==="15 with shield"));
});

test("promoted SRD legendary pool retains the implicit allowance and explicit action costs", () => {
    const stats=projectMonsterCombatStats({source:{release:"srd-5.1"},legendary:[
        {name:"Example strike",entries:["Test."]},
        {name:"Example movement (Costs 2 Actions)",entries:["Test."]}
    ]},"5e");
    const pool=stats.referencePools.find(p=>p.id==="legendary-actions");
    assert.equal(pool.maximum,3);
    assert.deepEqual(pool.spends.map(s=>s.cost),[1,2]);
    const unknown=projectMonsterCombatStats({legendary:[{name:"Unknown",entries:["Test."]}]},"");
    assert.equal(unknown.referencePools,undefined);
});

test("linked spell reference favors readable structured rules and explicit rolls", async () => {
    const {projectInlineReference}=await import("../.test-dist/integrations/rules-core/reference-detail.js");
    const lines=projectInlineReference({level:3,time:[{number:1,unit:"action"}],
        range:{type:"point",distance:{type:"feet",amount:100}},components:{v:true,s:true},
        duration:[{type:"timed",duration:{amount:1,type:"minute"},concentration:true}],
        officialTextLayout:"Duplicate text",source:{release:"srd-5.1"},
        entries:["A test effect deals {@damage 8d6} damage."],
        entriesHigherLevel:[{name:"At Higher Levels",entries:["Add {@damage 1d6}."]}]},"spell");
    assert.ok(lines.some(l=>l.text==="Casting time: 1 action"));
    assert.ok(lines.some(l=>l.text==="Range: 100 feet"));
    assert.ok(lines.some(l=>l.text==="Duration: Concentration, up to 1 minute"));
    assert.ok(lines.some(l=>l.rolls.some(r=>r.label==="8d6")));
    assert.ok(!lines.some(l=>l.text.includes("Duplicate text")||l.text.includes("srd-5.1")));
});

test("batch reference entry preserves sections, multicomponent dice and explicit counters", async () => {
    const { parseReferencePaste, manualTextRolls } = await import("../.test-dist/roster/manual-reference-paste.js");
    const { applyManualReferences } = await import("../.test-dist/roster/manual-reference-model.js");
    const parsed = parseReferencePaste("[Actions]\nArc | +5 to hit. Hit: 7 (2d6) fire damage plus 7 (2d6) cold damage.\n  Reach 10 feet.\n[Limited uses]\nExtra actions | 3 | Start of turn");
    assert.deepEqual(parsed.errors, []);
    assert.equal(parsed.entries[0].text, "+5 to hit. Hit: 7 (2d6) fire damage plus 7 (2d6) cold damage.\nReach 10 feet.");
    assert.deepEqual(manualTextRolls(parsed.entries[0].text).map(roll=>roll.label), ["+5 to hit","2d6 fire","2d6 cold"]);
    const stats = applyManualReferences({}, parsed.entries.map((entry,i)=>({id:String(i),...entry})));
    assert.deepEqual(stats.referenceSections[0].entries[0].rolls.map(roll=>roll.label), ["+5 to hit","2d6 fire","2d6 cold"]);
    assert.equal(stats.referencePools[0].maximum,3);
    assert.ok(parseReferencePaste("Unstructured paragraph with no entry separator").errors.length);
    assert.deepEqual(manualTextRolls("Invalid 101d6 and 2d1001."),[]);
});

test("behaviour triggers remain separate encounter references with typed rolls", async () => {
    const {parseReferencePaste,manualTextRolls}=await import("../.test-dist/roster/manual-reference-paste.js");
    const result=parseReferencePaste("[Traits]\nWard | A defensive trait.\n[Behaviours]\nBroken ward | When the ward depletes, roll 2d6 fire damage.\n[Actions]\nPulse | +4 to hit.");
    assert.deepEqual(result.errors,[]);
    assert.deepEqual(result.entries.map(x=>x.section),["Traits","Behaviours","Actions"]);
    assert.equal(manualTextRolls(result.entries[1].text)[0].label,"2d6 fire");
});
