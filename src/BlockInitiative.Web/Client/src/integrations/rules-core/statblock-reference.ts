import { getRulesCoreJson, isStatblockSourceId, nativeRulesetId } from "./client.js";
import type { StatblockSourceId } from "./client.js";
import { projectMonsterCombatStats } from "../../roster/monster-combat-stats.js";
import type { MonsterCombatStats } from "../../roster/monster-combat-stats.js";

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
    values: Record<string, Numeric>;
    naturalAttackAccuracy?: { profileId: string; modifier?: number }[];
    naturalAttackProfiles?: { profileId: string; damageDice?: { count: number; faces: number; staticModifier: number; damageTypeId: string }[] }[];
    referenceTraits?: { name: string; description: string }[];
    levelAbilities?: {
        id: string; shape: string; lengthFeet: number; widthFeet?: number;
        saveId: string; saveDc: number; usageGroupId: string; usesPerEncounter: number;
        damageTypeId?: string; damageDice?: number; damageDieFaces?: number;
        pushFeet?: number; lingeringDamageDieFaces?: number; maximumTargets?: number;
        control?: { name: string; onFailedSave: string };
    }[];
};
type Envelope = {
    contractVersion: number; rulesetId: string; fingerprint: string; ruleId: string;
    minimumLevel: number; maximumLevel: number;
    presets?: Reference["presets"]; selectedPresetId?: string | null; preview?: Projection;
    result?: { level?: number; originId?: string; preview?: { statblock?: Projection };
        loadout?: { name: string; quantity: number }[]; tactics?: string };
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
    stats.maxHp = value("hit-points.maximum");
    stats.initiativeModifier = value("initiative");
    stats.armorClass = display("ac.normal");
    stats.touchArmorClass = display("ac.touch");
    stats.flatFootedArmorClass = display("ac.flat-footed");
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
    stats.referenceNotes = [
        ...(projection.sizeId ? [`Size: ${title(projection.sizeId.replace(/^size\./, ""))}`] : []),
        ...(display("ac.base") === null ? [] : [`Base AC: ${display("ac.base")}`]),
        ...(display("ac.touch-flat-footed") === null ? [] : [`Exposed Touch AC: ${display("ac.touch-flat-footed")}`]),
        ...["fortitude","reflex","will"].flatMap(save => display("save." + save) === null ? [] : [`${save}: ${display("save." + save)}`]),
        ...(projection.naturalAttackAccuracy ?? []).map(a => {
            const profile = projection.naturalAttackProfiles?.find(row => row.profileId === a.profileId);
            const damage = profile?.damageDice?.map(d =>
                `${d.count ? `${d.count}d${d.faces}${d.staticModifier ? (d.staticModifier > 0 ? "+" : "") + d.staticModifier : ""}` : d.staticModifier} ${d.damageTypeId}`
            ).join(" + ");
            return `${a.profileId}${typeof a.modifier === "number" ? ` ${a.modifier >= 0 ? "+" : ""}${a.modifier} to hit` : ""}${damage ? ` · ${damage}` : ""}`;
        }),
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
