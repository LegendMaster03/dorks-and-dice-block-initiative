/**
 * Native Rules Core consumer gateway. Resolves the active first-party ruleset,
 * searches canonical rule content, and reports unavailable or unauthorized
 * responses without falling back to local rules adjudication.
 */

/** The first-party ruleset used for Dorks & Dice mechanics. */
export const nativeRulesetId = "first-party-001";

export const statblockSources = {
    [nativeRulesetId]: { label: "Dorks & Dice", edition: "" },
    "dnd-5e": { label: "D&D 5e (SRD 5.1)", edition: "5e" },
    "dnd-5-5e": { label: "D&D 5.5e (SRD 5.2.1)", edition: "5.5e" }
} as const;
export type StatblockSourceId = keyof typeof statblockSources;

export function isStatblockSourceId(value: string): value is StatblockSourceId {
    return Object.hasOwn(statblockSources, value);
}

export async function listStatblockSources(): Promise<StatblockSourceId[]> {
    const rulesets = await listReadableRulesets();
    return Object.keys(statblockSources).filter(isStatblockSourceId)
        .filter(id => rulesets.some(item => item.id === id));
}

export interface RuleBrowserLink {
    toolSlug: string;
    toolRelativePath: string;
    routeIdentity: string;
}

export interface RulesCoreSearchMatch {
    id: string;
    rulesetId: string;
    ruleId: string;
    displayName: string;
    category: string;
    /** Exact native catalog snapshot used to populate this match. */
    fingerprint: string | null;
    presetId?: string;
    level?: number;
    referenceKind?: "native-preset" | "native-progression" | "legacy-reference" | "fixed";
}

interface NativeRulesetsResponse {
    rulesets: Array<{ id: string; capabilities: { read: boolean; npcReferenceContractVersion?: number; combatantSearchContractVersion?: number }; npcReferenceContractVersion?: number }>;
}

interface NativeRulesPage {
    rulesetId: string;
    fingerprint: string;
    total: number;
    rules: Array<{ id: string; name: string; kind: string }>;
}

const gateway = "/tool-host/registrations/rules-core/api/upstream";
const safeRuleId = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
const fingerprintPattern = /^[a-f0-9]{64}$/i;

/**
 * Read the live native catalog through the user-authenticated Site gateway.
 * The current fingerprint identifies a version; it is not an access grant.
 */
async function listReadableRulesets(): Promise<NativeRulesetsResponse["rulesets"]> {
    const response = await getRulesCoreJson<NativeRulesetsResponse>(
        "/api/consumer/v1/rulesets", "Rules Core ruleset catalog");
    if (!Array.isArray(response?.rulesets)) {
        throw new Error("Rules Core returned an invalid ruleset catalog.");
    }
    return response.rulesets.filter(item => typeof item?.id === "string" && item.capabilities?.read === true);
}

export async function searchRulesCoreEntity(
    categories: readonly string[],
    query: string,
    limit: number,
    rulesetId: StatblockSourceId = nativeRulesetId,
    knownRuleset?: NativeRulesetsResponse["rulesets"][number]
): Promise<RulesCoreSearchMatch[]> {
    const term = query.trim();
    if (term.length < 2) return [];
    if (term.length > 200) {
        throw new Error("Rules Core searches can not exceed 200 characters.");
    }
    const pageSize = Math.max(1, Math.min(100, Math.trunc(limit) || 1));
    const ruleset = knownRuleset?.id === rulesetId ? knownRuleset : (await listReadableRulesets()).find(item => item.id === rulesetId);
    if (!ruleset) throw new Error("Rules Core has not loaded the selected ruleset.");
    const npcSupported = rulesetId === nativeRulesetId
        && (ruleset.npcReferenceContractVersion ?? ruleset.capabilities.npcReferenceContractVersion) === 1;
    const supported = categories.filter(category => category !== "originNpcPreset" || npcSupported);
    const pages = await Promise.all(supported.map(category =>
        getRulesCoreJson<NativeRulesPage>(
            `/api/consumer/v1/rulesets/${rulesetId}/rules?category=${encodeURIComponent(category)}`
                + `&q=${encodeURIComponent(term)}&limit=${pageSize}&offset=0`,
            `Rules Core ${category} search`)));
    return pages.flatMap((page, index) => {
        if (page?.rulesetId !== rulesetId || !Array.isArray(page.rules)
            || !fingerprintPattern.test(page.fingerprint ?? "")) {
            throw new Error("Rules Core returned an invalid native search response.");
        }
        return page.rules
            .filter(rule => rule?.kind === supported[index]
                && typeof rule.id === "string" && safeRuleId.test(rule.id)
                && typeof rule.name === "string" && rule.name.trim())
            .map(rule => ({
                id: `native:${rulesetId}:${rule.id}`,
                rulesetId,
                ruleId: rule.id,
                displayName: rule.name,
                category: rule.kind,
                fingerprint: page.fingerprint
            }));
    }).sort((left, right) => left.displayName.localeCompare(right.displayName))
        .slice(0, pageSize);
}

export async function getRulesCoreJson<T>(
    path: string,
    label: string,
    accessDeniedMessage = "Rules Core access is required for this operation."
): Promise<T> {
    let response: Response;
    try {
        response = await fetch(`${gateway}${path}`, {
            credentials: "same-origin",
            headers: { Accept: "application/json" }
        });
    } catch {
        throw new Error(`${label} is not available right now.`);
    }

    if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
            throw new Error(accessDeniedMessage);
        }
        throw new Error(`${label} returned HTTP ${response.status}.`);
    }

    const body = await response.text();
    if (!body.trim()) throw new Error(`${label} returned an empty response.`);
    try {
        return JSON.parse(body) as T;
    } catch {
        throw new Error(`${label} returned an unreadable response.`);
    }
}

/** A native combatant search returns presentation variants, not additional
 * creature definitions. Older Core deployments retain their existing search. */
export async function searchNativeCombatants(query: string, limit: number): Promise<RulesCoreSearchMatch[]> {
    const term = query.trim();
    if (term.length < 2) return [];
    if (term.length > 200) throw new Error("Rules Core searches can not exceed 200 characters.");
    const pageSize = Math.max(1, Math.min(100, Math.trunc(limit) || 1));
    const ruleset = (await listReadableRulesets()).find(item => item.id === nativeRulesetId);
    if (!ruleset) throw new Error("Rules Core has not loaded the selected ruleset.");
    if (ruleset.capabilities.combatantSearchContractVersion !== 1)
        return searchRulesCoreEntity(["monster", "originNpcPreset"], query, limit, nativeRulesetId, ruleset);
    type Page = { contractVersion: number; rulesetId: string; fingerprint: string;
        matches: { ruleId: string; name: string; referenceKind: RulesCoreSearchMatch["referenceKind"]; presetId?: string | null; level?: number | null }[] };
    const [page, npcs] = await Promise.all([
        getRulesCoreJson<Page>(`/api/consumer/v1/rulesets/${nativeRulesetId}/combatant-search?q=${encodeURIComponent(term)}&limit=${pageSize}&offset=0`, "Rules Core combatant search"),
        searchRulesCoreEntity(["originNpcPreset"], query, pageSize, nativeRulesetId, ruleset)
    ]);
    if (page.contractVersion !== 1 || page.rulesetId !== nativeRulesetId || !fingerprintPattern.test(page.fingerprint)
        || !Array.isArray(page.matches)) throw new Error("Rules Core returned invalid combatant search results.");
    const monsters: RulesCoreSearchMatch[] = page.matches.flatMap(row => {
        if (!row || !safeRuleId.test(row.ruleId) || !row.ruleId.startsWith("monster.")
            || typeof row.name !== "string" || !row.name.trim()
            || !["native-preset","native-progression","legacy-reference","fixed"].includes(row.referenceKind ?? "")) return [];
        const level = row.level ?? undefined, presetId = row.presetId ?? undefined;
        if (level !== undefined && (!Number.isInteger(level) || level < 1 || level > 1000)) return [];
        if (row.referenceKind === "native-preset" && (!presetId || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/.test(presetId) || level === undefined)) return [];
        if (row.referenceKind !== "native-preset" && presetId) return [];
        return [{id:`native:${nativeRulesetId}:${row.ruleId}`, rulesetId:nativeRulesetId, ruleId:row.ruleId,
            displayName:row.name, category:"monster", fingerprint:page.fingerprint,
            referenceKind:row.referenceKind, level, presetId}];
    });
    return [...monsters, ...npcs].slice(0, pageSize);
}

/** Retain navigation already recorded in old saves. Native API supplies no browser links. */
export function toHostedToolHref(link: RuleBrowserLink | null | undefined): string | null {
    const slug = link?.toolSlug?.trim();
    const relativePath = link?.toolRelativePath?.trim();
    if (!slug || !relativePath || !relativePath.startsWith("/")) return null;
    return `/tools/${encodeURIComponent(slug)}${relativePath}`;
}
