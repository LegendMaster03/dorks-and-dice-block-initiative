/**
 * Retrieves native Rules Core monster entries and projects combat stats for
 * roster templates. Rule content is sourced from Rules Core; the tracker
 * retains references and user-edited encounter values separately.
 */

import { projectMonsterCombatStats } from "../../roster/monster-combat-stats.js";
import type { MonsterCombatStats } from "../../roster/monster-combat-stats.js";
import { getRulesCoreJson, nativeRulesetId, searchRulesCoreEntity } from "./client.js";
import type { RuleBrowserLink, RulesCoreSearchMatch } from "./client.js";

import { loadReference, parseTemplateIdentity, variantTemplateId } from "./statblock-reference.js";
import type { Reference, Variant } from "./statblock-reference.js";

export type MonsterSearchMatch = RulesCoreSearchMatch;

export interface MonsterTemplate {
    match: MonsterSearchMatch;
    name: string;
    maxHp: number | null;
    initiativeModifier: number | null;
    armorClass: string | null;
    touchArmorClass: string | null;
    flatFootedArmorClass: string | null;
    challengeRating: string | null;
    combatStats: MonsterCombatStats;
    document: Record<string, unknown>;
    browserLink: RuleBrowserLink | null;
    reference?: Reference;
}

interface NativeMonsterDetail {
    rulesetId: string;
    fingerprint: string;
    rule: {
        id: string;
        name: string;
        kind: string;
        definition: unknown;
    };
}

export async function searchRulesCoreMonsters(
    query: string,
    limit = 8
): Promise<MonsterSearchMatch[]> {
    return searchRulesCoreEntity(["monster", "originNpcPreset"], query, limit);
}

/**
 * One validated native monster detail reader for new selections and saved
 * encounter rehydration. No legacy source or resolved-rule fallback.
 */
async function readNativeMonsterDocument(
    match: MonsterSearchMatch
): Promise<{ name: string; document: Record<string, unknown>; fingerprint: string }> {
    if (match.rulesetId !== nativeRulesetId || match.category !== "monster"
        || !/^monster\.[a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(match.ruleId)) {
        throw new Error("Rules Core returned an invalid native monster identity.");
    }

    const detail = await getRulesCoreJson<NativeMonsterDetail>(
        `/api/consumer/v1/rulesets/${encodeURIComponent(match.rulesetId)}/rules/${encodeURIComponent(match.ruleId)}`,
        "Rules Core monster details");
    if (detail?.rulesetId !== match.rulesetId
        || detail.rule?.id !== match.ruleId
        || detail.rule?.kind !== "monster"
        || !isRecord(detail.rule.definition)) {
        throw new Error("Rules Core returned a mismatched native monster definition.");
    }
    if (!/^[a-f0-9]{64}$/i.test(detail.fingerprint ?? "")) {
        throw new Error("Rules Core returned an invalid catalog fingerprint.");
    }

    const native = detail.rule.definition;
    if (native.id !== match.ruleId || native.kind !== "monster"
        || !isRecord(native.definition)) {
        throw new Error("Rules Core returned an invalid native monster stat block.");
    }
    return {
        name: typeof detail.rule.name === "string" && detail.rule.name.trim()
            ? detail.rule.name.trim() : match.displayName,
        fingerprint: detail.fingerprint,
        document: native.definition
    };
}

export async function loadMonsterTemplate(
    match: MonsterSearchMatch, variant?: Variant, announce = true
): Promise<MonsterTemplate> {
    const npc = match.category === "originNpcPreset";
    const record = npc ? { name: match.displayName, document: {} as Record<string, unknown>, fingerprint: match.fingerprint }
        : await readNativeMonsterDocument(match);
    const {name, document} = record;
    const reference = (npc || typeof (document as Record<string, unknown>).progressionId === "string")
        ? await loadReference(match.ruleId, match.fingerprint ?? record.fingerprint ?? "",
            variant)
        : undefined;
    if (variant && !reference) throw new Error("This statblock has no authored level progression.");
    const combatStats = reference?.stats ?? projectMonsterCombatStats(document);
    if (reference) match = { ...match, fingerprint: match.fingerprint ?? record.fingerprint,
        id: variantTemplateId(match.ruleId, reference) };
    const template: MonsterTemplate = {
        match,
        name,
        maxHp: combatStats.maxHp,
        initiativeModifier: combatStats.initiativeModifier,
        armorClass: combatStats.armorClass,
        touchArmorClass: combatStats.touchArmorClass,
        flatFootedArmorClass: combatStats.flatFootedArmorClass,
        challengeRating: readChallengeRating(document.cr),
        combatStats,
        document,
        browserLink: null,
        reference
    };
    if (announce) announceTemplateLink(template);
    return template;
}

/** Rehydrate the variant saved on this particular combatant. */
export async function loadSavedMonsterTemplate(templateId: string): Promise<MonsterTemplate | null> {
    const parsed = parseTemplateIdentity(templateId);
    if (!parsed) return null;
    const npc = parsed.ruleId.startsWith("npc-preset.");
    try {
        const detail = npc ? await getRulesCoreJson<NativeMonsterDetail>(
            `/api/consumer/v1/rulesets/${parsed.rulesetId}/rules/${parsed.ruleId}`, "Rules Core NPC details") : null;
        if (npc && (!parsed.variant || detail?.rule.id !== parsed.ruleId || detail.rule.kind !== "originNpcPreset"
            || detail.rulesetId !== parsed.rulesetId)) return null;
        return await loadMonsterTemplate({
            id: templateId, rulesetId: parsed.rulesetId, ruleId: parsed.ruleId,
            category: npc ? "originNpcPreset" : "monster",
            displayName: detail?.rule.name ?? "", fingerprint: detail?.fingerprint ?? null
        }, parsed.variant, false);
    } catch (error) {
        // Removed catalog entries do not prevent opening the saved encounter.
        if (error instanceof Error && /returned HTTP 404\./.test(error.message)) return null;
        throw error;
    }
}

export async function loadNativeMonsterCombatStats(templateId: string): Promise<MonsterCombatStats | null> {
    return (await loadSavedMonsterTemplate(templateId))?.combatStats ?? null;
}

function announceTemplateLink(template: MonsterTemplate): void {
    window.dispatchEvent(new CustomEvent("block-initiative:rules-core-template-link", {
        detail: {
            templateId: template.match.id,
            browserLink: template.browserLink,
            combatStats: template.combatStats
        }
    }));
}

function readChallengeRating(value: unknown): string | null {
    if (typeof value === "number" || typeof value === "string") return String(value);
    if (!isRecord(value)) return null;
    const cr = value.cr;
    return typeof cr === "number" || typeof cr === "string" ? String(cr) : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
