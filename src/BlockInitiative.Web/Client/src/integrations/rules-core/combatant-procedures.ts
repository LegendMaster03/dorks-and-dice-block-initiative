/** Read-only native encounter procedure projection. Rules Core owns the values. */
import { getRulesCoreJson, nativeRulesetId } from "./client.js";
import { parseTemplateIdentity } from "./statblock-reference.js";
import { projectEncounterAttacks, type EncounterAttack } from "../../encounter-attack-rolls.js";

export type ProcedureType = "standard" | "advanced" | "swarm";
export type Part = {
    id: string;
    name: string;
    note: string;
    maximum: number | null;
    current: number | null;
    impaired: boolean;
};
export type Swarm = {
    maximum: number;
    threshold: number;
    initiative: number | null;
    speed: string;
    footprint: string;
    formation: string;
    attack: EncounterAttack | null;
    bloodiedAttack: EncounterAttack | null;
    baseMaximum?: number | null;
    baseCurrent?: number | null;
    baseInitiative?: number | null;
};
export type Procedure = { type: ProcedureType; templateId: string | null; parts: Part[]; swarm: Swarm | null; profile?: "chaos" };
export const standardProcedure = (): Procedure => ({
    type: "standard",
    templateId: null,
    parts: [],
    swarm: null,
});
export function isProcedureType(type: unknown): type is ProcedureType {
    return type === "standard" || type === "advanced" || type === "swarm";
}
const record = (value: unknown): Record<string, unknown> | null =>
    value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const label = (value: unknown) => (typeof value === "string" ? value.slice(0, 500) : "");
const hp = (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1_000_000 ? value : null;
function attack(value: unknown): EncounterAttack | null {
    const row = record(value);
    if (!row || typeof row.profileId !== "string" || typeof row.attackBonus !== "number") return null;
    return (
        projectEncounterAttacks(
            [{ profileId: row.profileId, modifier: row.attackBonus }],
            [{ profileId: row.profileId, damageDice: row.damageDice as never }],
        )[0] ?? null
    );
}
function savedAttack(value: unknown): EncounterAttack | null {
    const row = record(value);
    return row && typeof row.id === "string"
        ? attack({ profileId: row.id, attackBonus: row.modifier, damageDice: row.damage })
        : null;
}
/** Bounds all persisted state and refuses unsupported or incomplete projections. */
export function normalizeProcedure(value: unknown): Procedure {
    const row = record(value);
    if (!row || !isProcedureType(row.type)) return standardProcedure();
    const templateId = typeof row.templateId === "string" ? row.templateId.slice(0, 400) : null;
    if (row.type === "advanced") {
        const parts = (Array.isArray(row.parts) ? row.parts.slice(0, 64) : []).flatMap((raw): Part[] => {
            const p = record(raw);
            if (!p || typeof p.id !== "string" || !p.id || typeof p.name !== "string") return [];
            return [
                {
                    id: label(p.id),
                    name: label(p.name),
                    note: label(p.note),
                    maximum: hp(p.maximum),
                    current: hp(p.current),
                    impaired: p.impaired === true,
                },
            ];
        });
        return { type: "advanced", templateId, parts, swarm: null, ...(row.profile === "chaos" ? { profile: "chaos" as const } : {}) };
    }
    if (row.type === "swarm") {
        const s = record(row.swarm);
        const maximum = hp(s?.maximum),
            threshold = hp(s?.threshold);
        if (!s || maximum === null || threshold === null || threshold < 1 || maximum <= threshold)
            return standardProcedure();
        return {
            type: "swarm",
            templateId,
            parts: [],
            swarm: {
                maximum,
                threshold,
                initiative: Number.isFinite(s.initiative) ? Number(s.initiative) : null,
                speed: label(s.speed),
                footprint: label(s.footprint),
                formation: label(s.formation),
                attack: savedAttack(s.attack),
                bloodiedAttack: savedAttack(s.bloodiedAttack),
                baseMaximum: hp(s.baseMaximum),
                baseCurrent: hp(s.baseCurrent),
                baseInitiative: Number.isFinite(s.baseInitiative) ? Number(s.baseInitiative) : null,
            },
        };
    }
    return standardProcedure();
}
export function swarmStrength(swarm: Swarm, current: number | null): "full" | "bloodied" | "defeated" | null {
    if (current === null) return null;
    return current <= 0 ? "defeated" : current <= swarm.threshold ? "bloodied" : "full";
}
export function isNativeMonster(templateId: string | undefined): boolean {
    const parsed = parseTemplateIdentity(templateId ?? "");
    return parsed?.rulesetId === nativeRulesetId && parsed.ruleId.startsWith("monster.");
}
export async function loadProcedure(
    templateId: string,
    type: "advanced" | "swarm",
    options: { formation?: string; attack?: string; maximum?: number } = {},
): Promise<Procedure> {
    const parsed = parseTemplateIdentity(templateId);
    if (!parsed || parsed.rulesetId !== nativeRulesetId || !parsed.ruleId.startsWith("monster."))
        throw new Error("Select a native creature first.");
    const prefix = `/api/consumer/v1/rulesets/${nativeRulesetId}`;
    const detail = await getRulesCoreJson<{ rulesetId: string; fingerprint: string; rule: { id: string } }>(
        `${prefix}/rules/${parsed.ruleId}`,
        "Rules Core creature identity",
    );
    if (
        detail.rulesetId !== nativeRulesetId ||
        detail.rule?.id !== parsed.ruleId ||
        !/^[a-f0-9]{64}$/i.test(detail.fingerprint)
    )
        throw new Error("Invalid Rules Core creature identity.");
    const q = new URLSearchParams({ fingerprint: detail.fingerprint, type });
    if (parsed.variant?.level !== undefined) q.set("level", String(parsed.variant.level));
    if (parsed.variant?.preset) q.set("preset", parsed.variant.preset);
    if (type === "swarm") {
        if (options.formation) q.set("formation", options.formation);
        if (options.attack) q.set("attack", options.attack);
        if (options.maximum !== undefined) q.set("maximumHitPoints", String(options.maximum));
    }
    const envelope = await getRulesCoreJson<Record<string, unknown>>(
        `${prefix}/combatant-reference/${parsed.ruleId}?${q}`,
        "Rules Core combatant procedure",
    );
    const preview = record(envelope.preview);
    if (
        !preview ||
        envelope.contractVersion !== 1 ||
        envelope.rulesetId !== nativeRulesetId ||
        envelope.ruleId !== parsed.ruleId ||
        envelope.fingerprint !== detail.fingerprint ||
        envelope.combatantType !== type
    )
        throw new Error("Mismatched Rules Core combatant procedure.");
    if (type === "advanced") {
        if (preview.status !== "partial" && preview.status !== "resolved")
            throw new Error("Advanced projection unavailable.");
        const parts = (Array.isArray(preview.advancedComponents) ? preview.advancedComponents : []).map(
            (raw) => {
                const p = record(raw) ?? {};
                return {
                    id: label(p.id),
                    name: label(p.id).replace(/[-.]/g, " "),
                    note: [
                        p.functionId,
                        p.movementMode && p.impairedSpeedPercent !== undefined
                            ? `${p.movementMode}: ${p.impairedSpeedPercent}% when impaired`
                            : null,
                    ]
                        .filter(Boolean)
                        .join(" · "),
                    maximum: null,
                    current: null,
                    impaired: false,
                };
            },
        );
        return normalizeProcedure({ type, templateId, parts, swarm: null });
    }
    const maximum = hp(preview.maximumHitPoints),
        threshold = hp(preview.bloodiedAtHitPoints);
    if (
        preview.status !== "preview" ||
        maximum === null ||
        threshold === null ||
        threshold < 1 ||
        threshold >= maximum
    )
        throw new Error("Invalid Swarm health projection.");
    const speed = Object.entries(record(preview.movementSpeeds) ?? {})
        .map(([mode, feet]) => `${mode} ${feet} ft.`)
        .join(", ");
    return {
        type,
        templateId,
        parts: [],
        swarm: {
            maximum,
            threshold,
            initiative: Number.isFinite(preview.initiativeModifier) ? Number(preview.initiativeModifier) : null,
            footprint: label(preview.footprintSizeId),
            speed,
            formation: options.formation ?? "cohesive",
            attack: attack(preview.attack),
            bloodiedAttack: attack(envelope.bloodiedAttack),
        },
    };
}
