/** Parse a deliberately small, documented plain-text format for user-supplied
 * combat references. This is not a bestiary authoring or PDF/OCR system.
 * Section headings and explicit name separators prevent guessing mechanics. */
import type { ManualReference } from "./manual-reference-model.js";
import { explicitFormula, signedModifier, type ReferenceRoll } from "./monster-reference-content.js";

export const referenceSectionNames = ["Actions", "Attacks", "Traits", "Bonus actions",
    "Reactions", "Legendary actions", "Lair actions", "Mythic actions", "Behaviours", "Spellcasting",
    "Skills", "Creature reference", "Hazards", "Limited uses", "Other"] as const;

export type PastedReference = Omit<ManualReference, "id">;

export function parseReferencePaste(raw: string): { entries: PastedReference[]; errors: string[] } {
    const entries: PastedReference[] = [];
    const errors: string[] = [];
    let section = "Actions";
    let current: PastedReference | undefined;
    for (const [index, original] of raw.replace(/\r/g, "").split("\n").entries()) {
        if (!original.trim()) continue;
        const line = original.trim();
        const heading = line.replace(/^#{1,6}\s+/, "").replace(/^\[|\]$/g, "").replace(/:$/, "");
        const sectionName = referenceSectionNames.find(value => value.toLowerCase() === heading.toLowerCase());
        if (sectionName) {
            section = sectionName;
            current = undefined;
            continue;
        }
        const explicit = /^(.{1,120}?)\s*\|\s*(.+)$/.exec(line);
        const conventional = /^\*{0,2}([A-Z][^.]{0,99}?)\.(?:\*{2})?\s*(.+)$/.exec(line);
        const entry = explicit ?? conventional;
        if (entry && !/^\s/.test(original)) {
            const name = entry[1].replace(/^\*+|\*+$/g, "").trim();
            const text = entry[2].trim();
            if (!name || !text) {
                errors.push(`Line ${index + 1}: enter a name and reference text.`);
                continue;
            }
            current = {section, name, text, modifier:"", formula:"", maximum:"", recovery:"", hide:false};
            // Limited-use entries can explicitly use a compact count/recovery syntax.
            if (section === "Limited uses") {
                const match = /^(\d{1,3})\s*\|\s*(.+)$/.exec(text);
                if (match) {
                    current.maximum = match[1];
                    current.recovery = match[2].trim();
                    current.text = "";
                }
            }
            entries.push(current);
        } else if (current) {
            current.text += "\n" + line;
        } else {
            errors.push(`Line ${index + 1}: use a heading and Name | description.`);
        }
    }
    if (entries.length > 32) errors.push("At most 32 reference entries can be stored for a combatant.");
    if (entries.some(entry => entry.text.length > 3000 || entry.recovery.length > 100))
        errors.push("A reference description exceeds 3,000 characters or recovery exceeds 100.");
    if (!entries.length) errors.push("No reference entries found.");
    return {entries, errors};
}

/** Roll only explicit numeric expressions. Preserve their damage-type labels
 * and distinct occurrences; equal formulas for separate types are separate rolls. */
export function manualTextRolls(text: string): ReferenceRoll[] {
    const rolls: ReferenceRoll[] = [];
    for (const match of text.matchAll(/(?<![\w])([+-]\d{1,5})\s+to hit\b|\b(?:Melee |Ranged |Melee or Ranged )?(?:Weapon |Spell )?Attack:\s*([+-]\d{1,5})(?=[,.;\s]|$)/gi)) {
        const modifier = Number(match[1]??match[2]);
        if (Math.abs(modifier) <= 10000 && !rolls.some(r => !r.dice && r.modifier === modifier))
            rolls.push({label: signedModifier(modifier)+" to hit", modifier});
    }
    for (const match of text.matchAll(/(?<![\w])((?:[1-9]\d{0,2})?d\d{1,4}(?:\s*[+-]\s*\d{1,5})?)(?![\w])/gi)) {
        const roll = explicitFormula(/^d/i.test(match[1])?"1"+match[1]:match[1]);
        if (!roll) continue;
        const suffix = text.slice((match.index ?? 0) + match[0].length);
        const type = /^\s*\)?\s*([a-z-]+)\s+damage\b/i.exec(suffix)?.[1];
        const label = roll.label + (type ? " " + type.toLowerCase() : "");
        rolls.push({...roll, label});
    }
    return rolls.slice(0, 24);
}
