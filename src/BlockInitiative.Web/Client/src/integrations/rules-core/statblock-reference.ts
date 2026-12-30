import { getRulesCoreJson, isStatblockSourceId, nativeRulesetId } from "./client.js";
import type { StatblockSourceId } from "./client.js";
import { projectMonsterCombatStats } from "../../roster/monster-combat-stats.js";
import type { MonsterCombatStats } from "../../roster/monster-combat-stats.js";

import { projectEncounterAttacks, type EncounterDamageDice } from "../../encounter-attack-rolls.js";
import { displayRuleId, signedModifier, type ReferenceSection, type ReferenceEntry, type ReferenceRoll, type ReferencePool } from "../../roster/monster-reference-content.js";

export type Variant = { level?: number; preset?: string; origin?: string };
export type Reference = {
    level: number; minimumLevel: number; maximumLevel: number; preset?: string; origin?: string;
    presets: { id: string; name: string; totalLevel: number }[];
    stats: MonsterCombatStats;
};

const slug = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/;
const identity = /^native:([a-z0-9-]+):((?:monster|npc-preset)\.[a-z0-9-]+(?:\.[a-z0-9-]+)*)(?:\?(level=(?:1000|[1-9][0-9]{0,2})(?:&(?:preset|origin)=[a-z0-9.-]+)?))?$/;
export function parseTemplateIdentity(id: string): { rulesetId: StatblockSourceId; ruleId: string; variant?: Variant } | null {
    const m = identity.exec(id);
    if (!m || !isStatblockSourceId(m[1]) || (m[1] !== nativeRulesetId
        && (m[3] || !m[2].startsWith("monster.")))) return null;
    const q = new URLSearchParams(m[3]);
    return { rulesetId: m[1], ruleId: m[2], variant: m[3] ? {
        level: Number(q.get("level")), preset: q.get("preset") ?? undefined, origin: q.get("origin") ?? undefined
    } : undefined };
}
export function variantTemplateId(ruleId: string, selection: Variant) {
    const q = new URLSearchParams({ level: String(selection.level) });
    if (selection.preset) q.set("preset", selection.preset);
    if (selection.origin) q.set("origin", selection.origin);
    return `native:${nativeRulesetId}:${ruleId}?${q}`;
}

type Numeric = { status?: string; value?: number };
type Projection = {
    creatureLevel?: number;
    sizeId?: string;
    creatureTypeId?: string;
    senses?: Record<string, number>;
    damageDefenses?: {id:string; damageTypeId:string; kind:string; amount?:number}[];
    resources?: {id:string; maximum:number; current?:number|null; recovery:string; spellLevel?:number}[];
    attackDamageRiders?: {id:string; attackProfileId:string; damageDice:{count:number;faces:number;staticModifier:number;damageTypeId:string}[]}[];
    attackConditionRiders?: {id:string;attackProfileId:string;trigger:string;saveId:string;saveDc:number;conditionId:string;durationRounds:number;maximumTargetSizeDifference?:number}[];
    regeneration?: {id:string;boundary:string;amount:number;minimumCurrentHitPoints:number;suppressingDamageTypes?:string[]}[];
    recipientSpellAccess?: {spellId?:string; castingAbility?:string; method?:string; status?:string}[];
    values: Record<string, Numeric>;
    naturalAttackAccuracy?: { profileId: string; modifier?: number }[];
    naturalAttackProfiles?: { profileId: string; reachFeet?: number; normalRangeFeet?: number; maximumRangeFeet?: number; damageDice?: { count: number; faces: number; staticModifier: number; damageTypeId: string }[] }[];
    referenceTraits?: { name: string; description: string }[];
    levelAbilities?: {
        id: string; shape: string; lengthFeet: number; widthFeet?: number;
        saveId: string; saveDc: number; usageGroupId: string; usesPerEncounter: number;
        damageTypeId?: string; damageDice?: number; damageDieFaces?: number;
        pushFeet?: number; lingeringDamageDieFaces?: number; maximumTargets?: number;
        control?: { name: string; onFailedSave: string };
    }[];
};
type NpcCombatReference = {
    weapons?: {profileId:string;name:string;delivery:string;governingAbility:string;handsUsed:number;
        modifier:number;damageDice:EncounterDamageDice[];reachFeet?:number;normalRangeFeet?:number;
        maximumRangeFeet?:number;defense:string;requiresShieldStowed:boolean;status:string}[];
    casting?: {castingAbility:string;attackModifier:number;saveDc:number;maximumTier:number;
        resources:{resources:{id:string;maximum:number;recovery:string}[]};
        spells:{spellId:string;tier:number;pointCost:number}[];limitedPointTiers:number[];pointCostsByTier?:Record<string,number>};
    shieldEquipped?:boolean;unresolved?:string[];
};
type Envelope = {
    contractVersion: number; rulesetId: string; fingerprint: string; ruleId: string;
    minimumLevel: number; maximumLevel: number;
    presets?: Reference["presets"]; selectedPresetId?: string | null; preview?: Projection;
    result?: { level?: number; originId?: string; preview?: { statblock?: Projection;
        classSpells?: { castingAbility:string;maximumSpellTier:number;spells?:{spellId:string;status:string;reason?:string}[] };
        originSpells?: {spells?: {spellId:string;status:string;available?:boolean}[]};
        encounterTalent?:{name:string;description:string;procedure:string};
        originTraitBindings?: {traitId:string}[]};
        loadout?: { itemId?:string; name: string; quantity: number }[]; tactics?: string; unmodeled?:string[]; liveCombatReady?:boolean; combatReference?:NpcCombatReference };
};

export async function loadReference(ruleId: string, fingerprint: string, selection: Variant = {}): Promise<Reference> {
    const npc = ruleId.startsWith("npc-preset.");
    if (!slug.test(ruleId) || !/^[a-f0-9]{64}$/i.test(fingerprint)
        || (selection.level !== undefined && (!Number.isInteger(selection.level) || selection.level < 1 || selection.level > 1000))
        || (selection.preset && (!slug.test(selection.preset) || npc))
        || (selection.origin && (!slug.test(selection.origin) || !npc))) throw new Error("Invalid native statblock selection.");
    const query = new URLSearchParams({ fingerprint });
    if (selection.level !== undefined) query.set("level", String(selection.level));
    if (selection.preset) query.set("preset", selection.preset);
    if (selection.origin) query.set("origin", selection.origin);
    const data = await getRulesCoreJson<Envelope>(
        `/api/consumer/v1/rulesets/${nativeRulesetId}/${npc ? "npc" : "creature"}-reference/${ruleId}?${query}`, "Rules Core statblock");
    const projection = npc ? data.result?.preview?.statblock : data.preview;
    const level = npc ? data.result?.level : projection?.creatureLevel;
    if (data.contractVersion !== 1 || data.rulesetId !== nativeRulesetId
        || data.ruleId !== ruleId || data.fingerprint !== fingerprint || !projection?.values
        || !Number.isInteger(data.minimumLevel) || !Number.isInteger(data.maximumLevel)
        || !Number.isInteger(level) || level! < data.minimumLevel || level! > data.maximumLevel
        || (selection.level !== undefined && level !== selection.level)
        || (selection.origin && selection.origin !== data.result?.originId)) {
        throw new Error("Rules Core returned a mismatched native statblock.");
    }
    const value = (key: string) => {
        const entry = projection.values[key];
        return entry?.status === "resolved" && Number.isFinite(entry.value) ? entry.value! : null;
    };
    const display = (key: string) => value(key)?.toString() ?? null;
    const stats = projectMonsterCombatStats({});
    stats.referenceKind = "native";
    stats.baseArmorClass = display("ac.base");
    stats.nativeSaves = Object.fromEntries(["fortitude","reflex","will"].flatMap(save=>{
        const modifier=value("save."+save);
        return modifier===null?[]:[[save,modifier]];
    }));
    stats.maxHp = value("hit-points.maximum");
    stats.initiativeModifier = value("initiative");
    stats.armorClass = display("ac.normal");
    stats.touchArmorClass = display("ac.touch");
    stats.flatFootedArmorClass = display("ac.flat-footed");
    stats.exposedTouchArmorClass = display("ac.touch-flat-footed");
    const keys = ["strength","dexterity","constitution","intelligence","wisdom","charisma"];
    for (const [i, key] of Object.keys(stats.abilities).entries()) {
        const a = stats.abilities[key as keyof typeof stats.abilities];
        a.score = value(`ability.${keys[i]}.score`);
        a.modifier = value(`ability.${keys[i]}.modifier`);
        a.save = value(`save.${keys[i]}`);
    }
    stats.speed = ["walk","fly","swim","climb","burrow"].flatMap(mode => {
        const feet = value("movement." + mode);
        return feet === null ? [] : [`${mode} ${feet} ft.`];
    }).join(", ") || null;
    stats.attacks = projectEncounterAttacks(projection.naturalAttackAccuracy ?? [], projection.naturalAttackProfiles ?? []);
    const combat=data.result?.combatReference;
    for(const weapon of combat?.weapons??[]){
        const [attack]=projectEncounterAttacks([weapon],[weapon]);
        if(!attack)continue;
        const label=`${weapon.name} · ${displayRuleId(weapon.delivery)} · ${displayRuleId(weapon.governingAbility)} · ${weapon.handsUsed} hand${weapon.handsUsed===1?"":"s"}`;
        attack.name=label;
        attack.summary=attack.summary.replace(weapon.profileId,label)+
            (weapon.defense==="touch"?" · Targets Touch AC":"")+
            (weapon.requiresShieldStowed?" · Stow shield first":"")+
            (weapon.status!=="resolved"?" · "+displayRuleId(weapon.status):"");
        stats.attacks.push(attack);
    }
    stats.referenceNotes = [
        ...(projection.sizeId ? [`Size: ${title(projection.sizeId.replace(/^size\./, ""))}`] : []),
        ...(display("ac.base") === null ? [] : [`Base AC: ${display("ac.base")}`]),
        ...["fortitude","reflex","will"].flatMap(save => display("save." + save) === null ? [] : [`${save}: ${display("save." + save)}`]),
        ...(projection.levelAbilities ?? []).map(a => [
            `${title(a.id)}: ${a.lengthFeet}-ft. ${a.shape}${a.widthFeet ? `, ${a.widthFeet} ft. wide` : ""}`,
            `DC ${a.saveDc} ${title(a.saveId)}`,
            a.damageDice && a.damageDieFaces && a.damageTypeId ? `${a.damageDice}d${a.damageDieFaces} ${title(a.damageTypeId)}` : null,
            a.maximumTargets ? `Up to ${a.maximumTargets} target${a.maximumTargets === 1 ? "" : "s"}` : null,
            a.pushFeet ? `Push ${a.pushFeet} ft. on a failed save` : null,
            a.lingeringDamageDieFaces ? `Lingering damage: 1d${a.lingeringDamageDieFaces}` : null,
            a.control ? `${a.control.name}: ${a.control.onFailedSave}` : null,
            `${a.usesPerEncounter} per encounter (${title(a.usageGroupId)} pool)`
        ].filter(Boolean).join(" · ")),
        ...(projection.referenceTraits ?? []).map(t => `${t.name}: ${t.description}`),
        ...(data.result?.loadout ?? []).map(item => `${item.name} × ${item.quantity} (suggested)`),
        ...(data.result?.tactics ? [data.result.tactics] : [])
    ];
    const sections: ReferenceSection[] = [];
    const add = (title: string, entries: ReferenceEntry[]) => { if(entries.length) sections.push({title,entries}); };
    const facts: ReferenceEntry[] = [];
    if(projection.creatureTypeId)facts.push({name:"Type", text:displayRuleId(projection.creatureTypeId)});
    if(projection.sizeId)facts.push({name:"Size", text:displayRuleId(projection.sizeId)});
    if(projection.senses)for(const [id,feet] of Object.entries(projection.senses))if(Number.isFinite(feet))
        facts.push({name:displayRuleId(id),text:`${feet} ft.`});
    const bab = value("combat.base-attack-bonus"), proficiency=value("proficiency.bonus");
    if(bab!==null)facts.push({name:"Base attack bonus",text:signedModifier(bab)});
    if(proficiency!==null)facts.push({name:"Proficiency",text:signedModifier(proficiency)});
    add("Creature particulars",facts);
    for (const [kind,field] of [["resistance","resistances"],["vulnerability","vulnerabilities"],["immunity","immunities"],["reduction","damageReduction"]] as const) {
        const rows=(projection.damageDefenses??[]).filter(row=>row.kind===kind).map(row=>
            displayRuleId(row.damageTypeId)+(Number.isFinite(row.amount)?` ${row.amount}${kind==="reduction"?"":"%"}`:""));
        if(rows.length)stats[field]=rows.join(", ");
    }
    add("Abilities",(projection.levelAbilities??[]).map(a=>{
        const text=[
            `${a.lengthFeet}-ft. ${a.shape}${a.widthFeet? `, ${a.widthFeet} ft. wide`:""}`,
            `DC ${a.saveDc} ${displayRuleId(a.saveId)}`,
            a.maximumTargets?`Up to ${a.maximumTargets} target${a.maximumTargets===1?"":"s"}`:null,
            a.pushFeet?`Push ${a.pushFeet} ft. on a failed save`:null,
            a.lingeringDamageDieFaces?`Lingering damage: 1d${a.lingeringDamageDieFaces}`:null,
            a.control?`${a.control.name}: ${a.control.onFailedSave}`:null,
            `${a.usesPerEncounter} per encounter (${displayRuleId(a.usageGroupId)} pool)`
        ].filter(Boolean).join(" · ");
        const rolls:ReferenceRoll[]=[];
        if(a.damageDice && a.damageDieFaces && a.damageTypeId)rolls.push({
            label:`${a.damageDice}d${a.damageDieFaces} ${displayRuleId(a.damageTypeId)}`,
            modifier:0,dice:{count:a.damageDice,faces:a.damageDieFaces}
        });
        if(a.lingeringDamageDieFaces)rolls.push({label:`1d${a.lingeringDamageDieFaces} lingering`,
            modifier:0,dice:{count:1,faces:a.lingeringDamageDieFaces}});
        return {name:displayRuleId(a.id),text,rolls};
    }));
    add("Traits",(projection.referenceTraits??[]).map(t=>({name:t.name,text:t.description})));
    add("Attack riders",[
        ...(projection.attackDamageRiders??[]).map(r=>({name:displayRuleId(r.id),text:`On ${displayRuleId(r.attackProfileId)}`,
            rolls:r.damageDice.map(d=>({label:`${d.count}d${d.faces}${d.staticModifier?signedModifier(d.staticModifier):""} ${displayRuleId(d.damageTypeId)}`,
                modifier:d.staticModifier,dice:{count:d.count,faces:d.faces}}))})),
        ...(projection.attackConditionRiders??[]).map(r=>({name:displayRuleId(r.id),text:
            `${displayRuleId(r.attackProfileId)} · ${displayRuleId(r.trigger)} · DC ${r.saveDc} ${displayRuleId(r.saveId)} · ${displayRuleId(r.conditionId)} (${r.durationRounds} rounds)${r.maximumTargetSizeDifference===undefined?"":` · Maximum target size difference ${r.maximumTargetSizeDifference}`}`}))
    ]);
    add("Regeneration",(projection.regeneration??[]).map(r=>({name:displayRuleId(r.id),
        text:`${r.amount} HP at ${displayRuleId(r.boundary)} (minimum current HP ${r.minimumCurrentHitPoints})${r.suppressingDamageTypes?.length?", suppressed by "+r.suppressingDamageTypes.map(displayRuleId).join(", "):""}`})));
    add("Resources",(projection.resources??[]).map(r=>({name:displayRuleId(r.id),
        text:`Maximum ${r.maximum} · ${displayRuleId(r.recovery)} recovery${r.spellLevel===undefined||r.spellLevel===null?"":` · Spell level ${r.spellLevel}`}`})));
    add("Skills and competencies",Object.entries(projection.values).flatMap(([id,result])=>{
        if(!/^(?:skill|competency)\..+\.total$/.test(id) || result.status!=="resolved"||!Number.isFinite(result.value))return [];
        return [{name:displayRuleId(id.replace(/\.total$/,"")),text:"",rolls:[{label:signedModifier(result.value!),modifier:result.value!}]}];
    }));
    add("Spell access",(projection.recipientSpellAccess??[]).flatMap(spell=>spell.spellId?[{name:displayRuleId(spell.spellId),
        text:[spell.castingAbility,spell.method,spell.status].filter(Boolean).map(x=>displayRuleId(x!)).join(" · "),links:[{name:displayRuleId(spell.spellId),ruleId:spell.spellId,category:"spell",rulesetId:nativeRulesetId}]}]:[]));
    const npcPreview=data.result?.preview;
    const casting=combat?.casting;
    if(casting)add("Spellcasting",[{name:displayRuleId(casting.castingAbility),
        text:`Save DC ${casting.saveDc} · Maximum tier ${casting.maximumTier} · Spell points`,
        rolls:[{label:signedModifier(casting.attackModifier)+" to hit",modifier:casting.attackModifier}]}]);
    add("Class spells",(npcPreview?.classSpells?.spells??[]).map(spell=>{
        const available=casting?.spells.find(s=>s.spellId===spell.spellId);
        return {
        name:displayRuleId(spell.spellId),text:available?
            `Tier ${available.tier} · ${available.pointCost} spell point${available.pointCost===1?"":"s"}`:
            [npcPreview?.classSpells?.castingAbility,spell.status,spell.reason].filter(Boolean).join(" · "),
        links:[{name:displayRuleId(spell.spellId),ruleId:spell.spellId,category:"spell",rulesetId:nativeRulesetId}]
    };}));
    add("Origin spells",(npcPreview?.originSpells?.spells??[]).flatMap(spell=>spell.spellId?[{
        name:displayRuleId(spell.spellId),text:spell.status??"",
        links:[{name:displayRuleId(spell.spellId),ruleId:spell.spellId,category:"spell",rulesetId:nativeRulesetId}]}]:[]));
    if(npcPreview?.encounterTalent)add("Encounter talent",[{name:npcPreview.encounterTalent.name,text:npcPreview.encounterTalent.description}]);
    add("Origin traits",(npcPreview?.originTraitBindings??[]).map(trait=>({name:displayRuleId(trait.traitId),text:"",
        links:[{name:displayRuleId(trait.traitId),ruleId:trait.traitId,category:"trait",rulesetId:nativeRulesetId}]})));
    add("Suggested equipment",(data.result?.loadout??[]).map(item=>({name:item.name,text:`× ${item.quantity}`,
        ...(item.itemId?{links:[{name:item.name,ruleId:item.itemId,category:"item",rulesetId:nativeRulesetId}]}:{})})));
    if(npc && data.result?.liveCombatReady===false)add("Reference coverage",[
        combat?{name:"DM-controlled combat reference",text:"Ordinary declared equipment and casting are resolved when available. Special procedures and combat events remain under DM control."}:
            {name:"Preview, not a fully authored combatant",text:"Rules Core has not resolved all executable NPC attacks and spell resources. Use the authored equipment, traits and tactics as reference; missing values are not inferred."},
        ...(combat?.unresolved??[]).map(text=>({name:"Unresolved",text})),
        ...(data.result.unmodeled??[]).map(text=>({name:"Unmodeled",text}))
    ]);
    if(data.result?.tactics)add("Tactics",[{name:"",text:data.result.tactics}]);
    // Use the shared authored identity. Multiple breath forms sharing one
    // allowance must not produce independently spendable counters.
    const pools=new Map<string,ReferencePool>();
    for(const r of projection.resources??[])if(Number.isSafeInteger(r.maximum)&&r.maximum>=0)
        pools.set(r.id,{id:r.id,name:displayRuleId(r.id),maximum:r.maximum,recovery:`${displayRuleId(r.recovery)} recovery`});
    const conflicts=new Set<string>();
    for(const ability of projection.levelAbilities??[]){
        const key=ability.usageGroupId;
        if(!key||!Number.isSafeInteger(ability.usesPerEncounter)||ability.usesPerEncounter<0)continue;
        const prior=pools.get(key);
        if(prior&&prior.maximum!==ability.usesPerEncounter){conflicts.add(key);continue;}
        if(!prior)pools.set(key,{id:key,name:displayRuleId(key),maximum:ability.usesPerEncounter,recovery:"Per encounter"});
    }
    if(casting){
        const limited=casting.limitedPointTiers??[];
        const costs=casting.spells.filter(s=>Number.isInteger(s.tier)&&s.tier>0&&Number.isSafeInteger(s.pointCost)&&s.pointCost>0);
        const byTier=new Map(costs.map(s=>[s.tier,s.pointCost]));
        // Full standard tier costs support upcasting as well as the base spell tier.
        for(const [key,cost] of Object.entries(casting.pointCostsByTier??{})){
            const tier=Number(key);
            if(Number.isInteger(tier)&&tier>=1&&tier<=casting.maximumTier&&Number.isSafeInteger(cost)&&cost>0)byTier.set(tier,cost);
        }
        for(const pool of casting.resources?.resources??[])if(Number.isSafeInteger(pool.maximum)&&pool.maximum>0)
            pools.set(pool.id,{id:pool.id,name:pool.id==="resource.spell-points"?"Spell points":displayRuleId(pool.id),
                maximum:pool.maximum,recovery:`${displayRuleId(pool.recovery)} recovery`,
                ...(pool.id==="resource.spell-points"?{spends:[...byTier].sort((a,b)=>a[0]-b[0]).map(([tier,cost])=>({
                    label:`Tier ${tier} (${cost} points)`,cost,
                    ...(limited.includes(tier)?{limitedPoolId:`npc.spell-tier.${tier}`}:{})}))}:{} )});
        for(const tier of limited)if(Number.isInteger(tier)&&tier>=6&&tier<=9)
            pools.set(`npc.spell-tier.${tier}`,{id:`npc.spell-tier.${tier}`,name:`Tier ${tier} spell use`,maximum:1,recovery:"Long rest"});
    }
    stats.referencePools=[...pools.values()].filter(pool=>!conflicts.has(pool.id));
    stats.referenceSections=sections;
    const presets = (data.presets ?? []).filter(p => slug.test(p.id) && typeof p.name === "string"
        && Number.isInteger(p.totalLevel) && p.totalLevel >= data.minimumLevel && p.totalLevel <= data.maximumLevel);
    if (selection.preset && !presets.some(p => p.id === selection.preset))
        throw new Error("Rules Core returned an unknown creature preset.");
    return { level: level!, minimumLevel: data.minimumLevel, maximumLevel: data.maximumLevel,
        presets, preset: data.selectedPresetId ?? selection.preset, origin: data.result?.originId, stats };
}

function title(value: string): string {
    return value.replace(/[-_.]+/g, " ").replace(/\b\w/g, character => character.toUpperCase());
}

export function scaledSetupHealth(current: number, maximum: number, previous: number | null, next: number | null) {
    if (!Number.isFinite(current) || current < 0 || current > maximum || maximum !== previous || next === null) return null;
    return { maximum: next, current: current === 0 ? 0 : Math.max(0, next - (maximum - current)) };
}
