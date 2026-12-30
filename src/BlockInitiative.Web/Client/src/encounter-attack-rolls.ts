import { parseEncounterDamageDraft, writeEncounterDamageDraft, type EncounterDamageDraft } from "./encounter-damage-draft.js";
import { D20_ROLL_MODES, formatD20Selection, normalizeD20RollMode, rollD20, rollDie, rollModeLabel } from "./dice/roll-selection.js";

export interface EncounterDamageDice {
    count: number;
    faces: number;
    staticModifier: number;
    damageTypeId: string;
}

export interface EncounterAttack {
    id: string;
    name?: string;
    modifier: number | null;
    damage: EncounterDamageDice[] | null;
    summary: string;
}

/** No formula parsing, inferred bonuses, or partial damage rolls. */
export function projectEncounterAttacks(
    accuracy: { profileId: string; modifier?: number }[],
    profiles: { profileId: string; damageDice?: EncounterDamageDice[]; reachFeet?:number; normalRangeFeet?:number; maximumRangeFeet?:number }[]
): EncounterAttack[] {
    return accuracy.flatMap(entry => {
        if (!/^[a-z0-9][a-z0-9._-]{0,119}$/i.test(entry.profileId)
            || accuracy.filter(row => row.profileId === entry.profileId).length !== 1) return [];
        const matching = profiles.filter(row => row.profileId === entry.profileId);
        const parts = matching.length === 1 ? matching[0].damageDice : undefined;
        const damage = Array.isArray(parts) && parts.length > 0 && parts.length <= 20
            && parts.every(part => part && bounded(part.count, 0, 100)
                && (part.count > 0 ? bounded(part.faces, 2, 1000) : bounded(part.faces, 0, 1000))
                && bounded(part.staticModifier, -10000, 10000)
                && /^[a-z0-9][a-z0-9._-]{0,119}$/i.test(part.damageTypeId)) ? parts : null;
        const modifier = bounded(entry.modifier, -10000, 10000) ? entry.modifier : null;
        const summary = [entry.profileId, modifier === null ? null : signed(modifier) + " to hit",
            damage ? "· " + damage.map(d => {
                const formula = d.count ? `${d.count}d${d.faces}${d.staticModifier ? signed(d.staticModifier) : ""}` : d.staticModifier;
                return `${formula} ${d.damageTypeId}`;
            }).join(" + ") : null,
            matching.length===1 && Number.isFinite(matching[0].reachFeet) ? `· Reach ${matching[0].reachFeet} ft.` : null,
            matching.length===1 && Number.isFinite(matching[0].normalRangeFeet) ? `· Range ${matching[0].normalRangeFeet}${Number.isFinite(matching[0].maximumRangeFeet)?"/"+matching[0].maximumRangeFeet:""} ft.` : null
        ].filter(Boolean).join(" ");
        return [{ id: entry.profileId, modifier, damage, summary }];
    });
}

export function rollEncounterDamage(parts: EncounterDamageDice[], die = (faces: number) => rollDie("normal", faces).selected): string {
    return resolveEncounterDamage(parts, die).map(part => part.display).join(" · ");
}

export function resolveEncounterDamage(parts: EncounterDamageDice[], die = (faces: number) => rollDie("normal", faces).selected) {
    return parts.map(({ count, faces, staticModifier, damageTypeId }) => {
        const rolls = Array.from({ length: count }, () => die(faces));
        const subtotal = rolls.reduce((sum, result) => sum + result, staticModifier);
        const calculation = rolls.length
            ? `[${rolls.join(", ")}]${staticModifier ? " " + signed(staticModifier) : ""} = `
            : "";
        return { type: damageTypeId, total: subtotal, display: `${calculation}${subtotal} ${damageTypeId}` };
    });
}

export function renderEncounterAttack(document: Document, attack: EncounterAttack, creatureName?: string): HTMLLIElement {
    const item = document.createElement("li");
    const name = attack.name ?? attack.id;
    item.append(attack.summary);
    if (attack.modifier === null && !attack.damage) return item;
    const controls = document.createElement("div");
    controls.className = "bi-attack-roll-controls";
    const result = document.createElement("span");
    result.setAttribute("role", "status");
    const button = (text: string, label: string, run: () => string) => {
        const control = document.createElement("button");
        control.type = "button";
        control.className = "btn bi-reference-roll";
        control.textContent = text;
        control.setAttribute("aria-label", label);
        control.addEventListener("click", () => { result.textContent = run(); });
        controls.append(control);
    };
    if (attack.modifier !== null) {
        const modifier = attack.modifier;
        const mode = document.createElement("select");
        mode.setAttribute("aria-label", `${name} roll mode`);
        for (const value of D20_ROLL_MODES) {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = rollModeLabel(value);
            mode.append(option);
        }
        controls.append(mode);
        button(signed(modifier), `Roll ${name} attack`, () => {
            const rolled = rollD20(normalizeD20RollMode(mode.value));
            return `${name}: ${formatD20Selection(rolled)} ${signed(modifier)} = ${rolled.selected + modifier}`;
        });
    }
    if (attack.damage) {
        const damage = attack.damage;
        let draft: EncounterDamageDraft | null = null;
        const send = document.createElement("button");
        send.type = "button";
        send.className = "btn";
        send.textContent = "Send to Sheet";
        send.disabled = true;
        send.setAttribute("aria-label", `Send ${name} damage to Sheet`);
        const sent = document.createElement("span");
        sent.setAttribute("aria-live", "polite");
        button(damage.map(d=>d.count?`${d.count}d${d.faces}${d.staticModifier?signed(d.staticModifier):""}`:String(d.staticModifier)).join(" + "), `Roll ${name} damage`, () => {
            const damageRoll = resolveEncounterDamage(damage);
            const now = Date.now();
            const action = [creatureName?.trim(), name].filter(Boolean).join(" · ").slice(0, 160);
            draft = parseEncounterDamageDraft({version: 1, action, parts: damageRoll, createdAt: now}, now);
            send.disabled = !draft;
            sent.textContent = "";
            return `${name}: ${damageRoll.map(part => part.display).join(" · ")}`;
        });
        send.addEventListener("click", () => {
            if (!draft) return;
            try {
                const now = Date.now();
                const ok = writeEncounterDamageDraft(window.localStorage, {...draft, createdAt: now}, now);
                sent.textContent = ok
                    ? "On the target’s Sheet, choose Use Tracker damage."
                    : "Could not send. Enter the roll on the Sheet manually.";
            } catch {
                sent.textContent = "Browser storage is unavailable. Enter the roll manually.";
            }
        });
        controls.append(send, sent);
    }
    controls.append(result);
    item.append(controls);
    return item;
}
function signed(value: number): string { return value >= 0 ? "+" + value : String(value); }
function bounded(value: unknown, minimum: number, maximum: number): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= minimum && value <= maximum;
}
