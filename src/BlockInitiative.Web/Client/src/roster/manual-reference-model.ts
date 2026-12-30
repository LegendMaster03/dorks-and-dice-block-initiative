/** Encounter-local additions and replacements; catalog records remain immutable. */
import { explicitFormula, signedModifier, type ReferenceEntry, type ReferenceSection, type ReferencePool } from "./monster-reference-content.js";
import { manualTextRolls } from "./manual-reference-paste.js";
import type { MonsterCombatStats } from "./monster-combat-stats.js";

export interface ManualReference {
    id: string;
    section: string;
    name: string;
    text: string;
    modifier: string;
    formula: string;
    maximum: string;
    recovery: string;
    hide: boolean;
}
const bounded = (value: unknown, length: number) => typeof value === "string" ? value.trim().slice(0, length) : "";
export function parseManualReferences(raw: string): ManualReference[] {
    try {
        const values: unknown = JSON.parse(raw);
        if (!Array.isArray(values)) return [];
        const ids = new Set<string>();
        return values.slice(0, 32).flatMap(row => {
            if (!row || typeof row !== "object") return [];
            const id = bounded(row.id, 80);
            if (!/^[\w-]+$/.test(id) || ids.has(id)) return [];
            ids.add(id);
            return [{ id, section: bounded(row.section, 80), name: bounded(row.name, 120),
                text: bounded(row.text, 3000), modifier: bounded(row.modifier, 8),
                formula: bounded(row.formula, 40), maximum: bounded(row.maximum, 6),
                recovery: bounded(row.recovery, 100), hide: row.hide === true }];
        });
    } catch { return []; }
}
const key = (value: string) => value.trim().toLowerCase();
export function applyManualReferences(stats: MonsterCombatStats, entries: ManualReference[], notes = ""): MonsterCombatStats {
    const sections: ReferenceSection[] = (stats.referenceSections ?? []).map(s => ({ ...s, entries: [...s.entries] }));
    let attacks = [...(stats.attacks ?? [])];
    const pools: ReferencePool[] = [...(stats.referencePools ?? [])];
    for (const row of entries) {
        if (!row.name || !row.section) continue;
        const section = sections.find(s => key(s.title) === key(row.section));
        const index = section?.entries.findIndex(e => key(e.name) === key(row.name)) ?? -1;
        if (key(row.section) === "attacks") attacks = attacks.filter(a => key(a.name ?? a.id) !== key(row.name));
        if (row.hide) {
            if (index >= 0) section!.entries.splice(index, 1);
            if(key(row.section)==="limited uses"){
                const poolIndex=pools.findIndex(p=>key(p.name)===key(row.name));
                if(poolIndex>=0)pools.splice(poolIndex,1);
            }
            continue;
        }
        const old = index >= 0 ? section!.entries[index] : undefined;
        const entry: ReferenceEntry = { name: row.name, text: row.text, rolls: [] };
        if (row.modifier && /^[+-]?\d+$/.test(row.modifier)) {
            const modifier = Number(row.modifier);
            if (Math.abs(modifier) <= 10000) entry.rolls!.push({ label: signedModifier(modifier) + " check", modifier });
        }
        if (key(row.section)==="skills" && !row.modifier && /^[+-]?\d+$/.test(row.text.trim())) {
            const modifier=Number(row.text);
            if(Number.isSafeInteger(modifier)&&Math.abs(modifier)<=10000)
                entry.rolls!.push({label:signedModifier(modifier)+" check",modifier});
        }
        const formula = explicitFormula(row.formula);
        if (formula) entry.rolls!.push(formula);
        // If the user did not override a roll, expose the explicit notation
        // already present in their copied text rather than making them retype it.
        for (const roll of manualTextRolls(row.text)) {
            if ((!roll.dice && row.modifier) || (roll.dice && row.formula)) continue;
            entry.rolls!.push(roll);
        }
        // Preserve source links/rolls only when the source description itself is unchanged.
        if (old && old.text === row.text) {
            entry.links = old.links;
            if (!row.modifier && !row.formula) entry.rolls = old.rolls;
        }
        if (index >= 0) section!.entries[index] = entry;
        else if (key(row.section)!=="limited uses") {
            if (section) section.entries.push(entry);
            else sections.push({ title: row.section, entries: [entry] });
        }
        const maximum = Number(row.maximum);
        if (row.maximum && Number.isSafeInteger(maximum) && maximum > 0 && maximum <= 1000) {
            const existing = pools.findIndex(p => key(p.name) === key(row.name));
            const pool = { ...(existing >= 0 ? pools[existing] : {}), id: existing >= 0 ? pools[existing].id : "manual-" + row.id,
                name: row.name, maximum, recovery: row.recovery || "DM controlled" };
            if (existing >= 0) pools[existing] = pool; else pools.push(pool);
        }
    }
    // Only an explicitly defined shared legendary pool activates these
    // options. A named cost is preserved; ordinary legendary actions cost one.
    // Mythic options remain DM-controlled and are identified as such.
    const legendaryIndex=pools.findIndex(pool=>key(pool.name)==="legendary actions");
    if(legendaryIndex>=0&&entries.some(row=>["legendary actions","mythic actions","limited uses"].includes(key(row.section)))){
        const pool=pools[legendaryIndex];
        const options=sections.filter(section=>["legendary actions","mythic actions"].includes(key(section.title)))
            .flatMap(section=>section.entries.flatMap(entry=>{
                if(!entry.name.trim())return [];
                const named=/\(Costs? (\d+) (?:Actions?|Uses?)\)/i.exec(entry.name);
                const cost=named?Number(named[1]):1;
                if(!Number.isSafeInteger(cost)||cost<1||cost>pool.maximum)return [];
                return [{label:(key(section.title)==="mythic actions"?"Mythic · ":"")+entry.name+(named?"":" (1 action)"),cost}];
            }));
        if(options.length)pools[legendaryIndex]={...pool,spends:options};
    }
    if (notes.trim()) sections.unshift({ title: "Encounter notes", entries: [{ name: "", text: notes.trim().slice(0, 5000) }] });
    return { ...stats, referenceSections: sections.filter(s => s.entries.length), attacks, referencePools: pools };
}
