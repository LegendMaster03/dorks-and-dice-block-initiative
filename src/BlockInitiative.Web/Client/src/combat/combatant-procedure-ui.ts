/** Combatant procedures are independent of initiative grouping. Legacy Kaiju
 * saves remain readable; new complex creatures use the general Advanced panel. */
import { getRulesCoreJson, nativeRulesetId } from "../integrations/rules-core/client.js";
import {
    isNativeMonster,
    loadProcedure,
    normalizeProcedure,
    standardProcedure,
    swarmStrength,
    isProcedureType,
} from "../integrations/rules-core/combatant-procedures.js";
import type { Procedure, Part, ProcedureType } from "../integrations/rules-core/combatant-procedures.js";
import {
    getEncounterCardSlot,
    mountEncounterCardState,
    removeEncounterCardState,
} from "../encounter-card-renderer.js";
import { loadSavedMonsterTemplate } from "../integrations/rules-core/monsters.js";
import { requestEnhancement } from "../render-lifecycle.js";
import { numberField, textField, actionButton } from "./combat-ui.js";
import { NON_NEGATIVE_TRACKER_LIMITS } from "../numeric-input-limits.js";

let nativeTypes: ProcedureType[] = [];
let accessGeneration = 0;
export async function discoverCombatantTypes(enabled: boolean): Promise<void> {
    const generation = ++accessGeneration;
    nativeTypes = [];
    if (!enabled) {
        requestEnhancement();
        return;
    }
    try {
        const result = await getRulesCoreJson<{
            rulesets: { id: string; capabilities: { read: boolean; combatantTypes?: unknown[] } }[];
        }>("/api/consumer/v1/rulesets", "Rules Core combatant types");
        if (generation !== accessGeneration) return;
        nativeTypes =
            result.rulesets
                .find((r) => r.id === nativeRulesetId && r.capabilities.read)
                ?.capabilities.combatantTypes?.filter(isProcedureType) ?? [];
    } catch {
        /* Standalone manual tracking remains usable. */
    }
    requestEnhancement();
}
export function readProcedure(card: HTMLElement | null): Procedure {
    try {
        return normalizeProcedure(JSON.parse(card?.dataset.combatProcedure ?? "null"));
    } catch {
        return standardProcedure();
    }
}
export function writeProcedure(card: HTMLElement, value: Procedure, notify = true): void {
    card.dataset.combatProcedure = JSON.stringify(value);
    if (notify) {
        card.dispatchEvent(new Event("input", { bubbles: true }));
        requestEnhancement();
    }
}
function fieldValue(card: HTMLElement, key: string, value: number | null) {
    const field = card.querySelector<HTMLInputElement>(`input[data-combat-field='${key}']`);
    if (field) {
        field.value = value === null ? "" : String(value);
        field.dispatchEvent(new Event("input", { bubbles: true }));
    }
}
function numericValue(card: HTMLElement, key: string): number | null {
    const input = card.querySelector<HTMLInputElement>(`input[data-combat-field='${key}']`);
    return input && Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : null;
}
function setInitiative(card: HTMLElement, value: number | null) {
    const input = card.querySelector<HTMLInputElement>("[data-field='modifier']");
    if (input) {
        input.value = value === null ? "" : String(value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }
}
function header(tag: string, text: string) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
}
function renderParts(card: HTMLElement, container: HTMLElement, procedure: Procedure, setup: boolean): void {
    const update = (parts: Part[]) => writeProcedure(card, { ...readProcedure(card), parts });
    container.append(
        header(
            "small",
            "Independent components and pools. The DM controls damage and impairment; authored movement effects remain reference guidance.",
        ),
    );
    const list = document.createElement("div");
    list.className = "bi-area-list";
    for (const part of procedure.parts) {
        const entry = document.createElement("div");
        entry.className = "bi-area-row";
        entry.dataset.procedurePart = part.id;
        const change = (patch: Partial<Part>) =>
            update(readProcedure(card).parts.map((p) => (p.id === part.id ? { ...p, ...patch } : p)));
        const row = document.createElement("div");
        row.className = "bi-row";
        row.append(header("strong", part.name || "Component"));
        if (setup)
            row.append(
                actionButton("Remove", "btn-outline-secondary", () => {
                    update(readProcedure(card).parts.filter((p) => p.id !== part.id));
                    renderSetup(card, true);
                }),
            );
        entry.append(row);
        if (setup) {
            entry.append(
                textField("Name", part.name, (value) => change({ name: value })),
                textField("Effect / notes", part.note, (value) => change({ note: value })),
            );
        } else if (part.note) entry.append(header("small", part.note));
        const fields = document.createElement("div");
        fields.className = "bi-combat-grid";
        fields.append(
            numberField(
                "Max HP / pool",
                part.maximum,
                (value) => change({ maximum: value }),
                "component-maximum",
                NON_NEGATIVE_TRACKER_LIMITS,
            ),
            numberField(
                "Current HP / pool",
                part.current,
                (value) => change({ current: value }),
                "component-current",
                NON_NEGATIVE_TRACKER_LIMITS,
            ),
        );
        const check = document.createElement("label");
        check.className = "bi-inline-check";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.dataset.procedureImpaired = "true";
        checkbox.checked = part.impaired;
        checkbox.onchange = () => change({ impaired: checkbox.checked });
        check.append(checkbox, " Impaired / depleted");
        entry.append(fields, check);
        list.append(entry);
    }
    container.append(list);
    if (setup)
        container.append(
            actionButton("+ Component or pool", "btn-outline-secondary", () => {
                const parts = readProcedure(card).parts;
                if (parts.length < 64)
                    update([
                        ...parts,
                        {
                            id: crypto.randomUUID(),
                            name: "New component",
                            note: "",
                            maximum: null,
                            current: null,
                            impaired: false,
                        },
                    ]);
                renderSetup(card, true);
            }),
        );
}
function syncPartValues(panel: HTMLElement, procedure: Procedure): void {
    for (const row of panel.querySelectorAll<HTMLElement>("[data-procedure-part]")) {
        const part = procedure.parts.find((p) => p.id === row.dataset.procedurePart);
        if (!part) continue;
        for (const [key, value] of [
            ["component-maximum", part.maximum],
            ["component-current", part.current],
        ] as const) {
            const input = row.querySelector<HTMLInputElement>(`input[data-combat-field='${key}']`);
            if (input && input !== document.activeElement) input.value = value === null ? "" : String(value);
        }
        const check = row.querySelector<HTMLInputElement>("[data-procedure-impaired]");
        if (check && check !== document.activeElement) check.checked = part.impaired;
    }
}
export function renderSetup(card: HTMLElement, force = false): void {
    const health = card.querySelector<HTMLElement>("[data-combat-setup='standard']");
    if (!health) return;
    const max = health.querySelector<HTMLInputElement>("input[data-combat-field='max-hp']");
    if (max) max.readOnly = readProcedure(card).type === "swarm";
    let procedure = readProcedure(card);
    const templateId = card.dataset.templateId;
    const native = isNativeMonster(templateId);
    // Do not carry a prior creature's native projection into a newly selected creature.
    if (procedure.templateId && procedure.templateId !== templateId) {
        if (procedure.swarm && numericValue(card, "max-hp") === procedure.swarm.maximum) {
            fieldValue(card, "max-hp", procedure.swarm.baseMaximum ?? null);
            fieldValue(card, "current-hp", procedure.swarm.baseCurrent ?? null);
            setInitiative(card, procedure.swarm.baseInitiative ?? null);
        }
        procedure = standardProcedure();
        writeProcedure(card, procedure, false);
    }
    let panel = card.querySelector<HTMLElement>(":scope > [data-role='combatant-procedure']");
    const key = JSON.stringify([
        procedure.type,
        procedure.templateId,
        nativeTypes,
        templateId,
        card.dataset.procedureLocked,
        procedure.parts.map((p) => p.id),
        procedure.profile,
        procedure.swarm,
    ]);
    if (panel && panel.dataset.key === key && !force) {
        syncPartValues(panel, procedure);
        return;
    }
    if (!panel) {
        panel = document.createElement("section");
        panel.dataset.role = "combatant-procedure";
        panel.className = "bi-combat-config";
        health.after(panel);
    }
    panel.dataset.key = key;
    panel.replaceChildren();
    const label = document.createElement("label");
    label.className = "bi-field";
    label.textContent = "Combatant type";
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Combatant type");
    const types: ProcedureType[] = native && nativeTypes.length ? [...nativeTypes] : ["standard", "advanced"];
    if (!types.includes(procedure.type)) types.push(procedure.type);
    for (const type of types) select.append(new Option(type[0].toUpperCase() + type.slice(1), type));
    select.value = procedure.type;
    const locked = card.dataset.procedureLocked === "true";
    select.disabled = locked;
    label.append(select);
    panel.append(label);
    const hint = header("small", "");
    hint.className = "bi-procedure-hint";
    panel.append(hint);
    const options = document.createElement("div");
    options.className = "bi-combat-grid";
    const formation = document.createElement("select");
    formation.setAttribute("aria-label", "Swarm formation");
    formation.append(new Option("Cohesive", "cohesive"), new Option("Loose", "loose"));
    formation.value = procedure.swarm?.formation ?? "cohesive";
    const attack = document.createElement("select");
    attack.setAttribute("aria-label", "Member attack");
    attack.append(new Option("Default member attack", ""));
    if (native && templateId && nativeTypes.includes("swarm")) {
        void loadSavedMonsterTemplate(templateId)
            .then((template) => {
                if (!attack.isConnected) return;
                const attacks = template?.combatStats.attacks ?? [];
                attack.options[0].textContent =
                    attacks.length > 1 ? "Select member attack" : "Default member attack";
                for (const profile of attacks) attack.append(new Option(profile.summary, profile.id));
                if (procedure.swarm?.attack?.id) attack.value = procedure.swarm.attack.id;
            })
            .catch(() => {
                /* Core returns unavailable instead of inventing an attack. */
            });
    }
    const maximum = document.createElement("input");
    maximum.type = "number";
    maximum.min = "2";
    maximum.max = "1000000";
    maximum.placeholder = "Default group HP";
    maximum.setAttribute("aria-label", "Swarm maximum HP");
    maximum.value = procedure.swarm ? String(procedure.swarm.maximum) : "";
    const fields = () => {
        options.hidden = select.value !== "swarm";
        panel.dataset.selectedType = select.value;
        hint.textContent = select.value === "advanced"
            ? "Track independent components or resource pools."
            : select.value === "swarm" ? "Track one group with shared health." : "Ordinary hit points and initiative.";
    };
    for (const [name, control] of [
        ["Formation", formation],
        ["Member attack", attack],
        ["Group HP", maximum],
    ] as const) {
        const wrap = document.createElement("label");
        wrap.className = "bi-field";
        wrap.textContent = name;
        wrap.append(control);
        options.append(wrap);
    }
    panel.append(options);
    fields();
    const message = header("small", locked ? "Type is fixed for existing combatants." : "");
    message.className = "bi-procedure-status";
    message.setAttribute("role", "status");
    const apply = actionButton("Apply combatant type", "btn-outline-secondary", () => void run());
    panel.append(apply, message);
    const showApply = () => {
        fields();
        apply.hidden = locked || (select.value === procedure.type && select.value !== "swarm");
    };
    select.onchange = showApply;
    formation.disabled = attack.disabled = maximum.disabled = locked;
    showApply();
    async function run() {
        if (!isProcedureType(select.value)) return;
        const type = select.value;
        const prior = readProcedure(card);
        if (card.dataset.procedureLocked === "true") {
            message.textContent = "Change combatant procedure before starting an encounter.";
            return;
        }
        const previousTemplate = card.dataset.templateId;
        apply.disabled = true;
        select.disabled = true;
        message.textContent = "Loading procedure…";
        try {
            let next: Procedure = standardProcedure();
            if (type === "advanced") {
                next =
                    native && nativeTypes.includes("advanced") && previousTemplate?.includes("?level=")
                        ? await loadProcedure(previousTemplate, "advanced")
                        : { type, templateId: null, parts: [], swarm: null };
                if (prior.type === "advanced")
                    next.parts = [
                        ...next.parts.map((p) => {
                            const old = prior.parts.find((x) => x.id === p.id);
                            return old
                                ? { ...p, maximum: old.maximum, current: old.current, impaired: old.impaired }
                                : p;
                        }),
                        ...prior.parts.filter((p) => !next.parts.some((x) => x.id === p.id)),
                    ];
            } else if (type === "swarm") {
                if (!previousTemplate || !isNativeMonster(previousTemplate))
                    throw new Error("Select a native creature first.");
                if (maximum.value && !maximum.reportValidity()) return;
                if (attack.options.length > 2 && !attack.value)
                    throw new Error("Select the member attack used by the swarm.");
                next = await loadProcedure(previousTemplate, "swarm", {
                    formation: formation.value,
                    attack: attack.value.trim() || undefined,
                    maximum: maximum.value ? maximum.valueAsNumber : undefined,
                });
            }
            if (!card.isConnected || card.dataset.templateId !== previousTemplate || !panel?.isConnected)
                return;
            const oldMax = numericValue(card, "max-hp"),
                oldCurrent = numericValue(card, "current-hp");
            const modifier = card.querySelector<HTMLInputElement>("[data-field='modifier']")?.valueAsNumber;
            if (next.swarm) {
                next.swarm.baseMaximum = prior.swarm ? (prior.swarm.baseMaximum ?? null) : oldMax;
                next.swarm.baseCurrent = prior.swarm ? (prior.swarm.baseCurrent ?? null) : oldCurrent;
                next.swarm.baseInitiative = prior.swarm
                    ? (prior.swarm.baseInitiative ?? null)
                    : Number.isFinite(modifier)
                      ? modifier!
                      : null;
            }
            writeProcedure(card, next);
            if (next.swarm) {
                const damage =
                    prior.swarm && oldMax !== null && oldCurrent !== null
                        ? Math.max(0, oldMax - oldCurrent)
                        : 0;
                fieldValue(card, "max-hp", next.swarm.maximum);
                fieldValue(
                    card,
                    "current-hp",
                    oldCurrent === 0 && prior.swarm ? 0 : Math.max(0, next.swarm.maximum - damage),
                );
                if (next.swarm.initiative !== null) setInitiative(card, next.swarm.initiative);
            } else if (prior.swarm) {
                fieldValue(card, "max-hp", prior.swarm.baseMaximum ?? null);
                fieldValue(card, "current-hp", prior.swarm.baseCurrent ?? null);
                setInitiative(card, prior.swarm.baseInitiative ?? null);
            }
            renderSetup(card, true);
        } catch (error) {
            message.textContent = error instanceof Error ? error.message : "Procedure unavailable.";
        } finally {
            apply.disabled = false;
            select.disabled = false;
        }
    }
    if (procedure.type === "advanced") {
        const profile = document.createElement("select");
        profile.setAttribute("aria-label", "Advanced combat procedure");
        profile.append(new Option("Independent components and pools", ""), new Option("Chaos and vulnerable areas (optional)", "chaos"));
        profile.value = procedure.profile ?? "";
        profile.disabled = locked;
        const profileField = document.createElement("label");
        profileField.className = "bi-field";
        profileField.append("Advanced combat procedure", profile);
        panel.append(profileField);
        profile.onchange = () => {
            const next = readProcedure(card);
            if (profile.value === "chaos") next.profile = "chaos";
            else delete next.profile;
            writeProcedure(card, next);
            renderSetup(card, true);
        };
        if (procedure.profile === "chaos") {
            const extra = document.createElement("details");
            extra.innerHTML = "<summary>Additional independent components or pools</summary>";
            extra.open = procedure.parts.length > 0;
            renderParts(card, extra, procedure, true);
            panel.append(extra);
        } else renderParts(card, panel, procedure, true);
    }
    if (procedure.swarm)
        panel.append(
            header(
                "p",
                `Swarm · ${procedure.swarm.maximum} HP · Bloodied at ${procedure.swarm.threshold} HP · ${procedure.swarm.formation} · ${displayFootprint(procedure.swarm.footprint)}`,
            ),
        );
}
export function displayFootprint(value: string): string {
    return value.replace(/^size\./, "").replace(/[-_.]/g, " ").replace(/\b\w/g, char => char.toUpperCase());
}
export function renderRunner(setup: HTMLElement, card: HTMLElement): void {
    const procedure = readProcedure(setup);
    if (procedure.type === "standard" || (procedure.profile === "chaos" && procedure.parts.length === 0)) {
        removeEncounterCardState(card, "procedure");
        return;
    }
    const slot = getEncounterCardSlot(card, "state");
    let panel = slot?.querySelector<HTMLElement>("[data-card-state='procedure']") ?? null;
    const key = JSON.stringify([
        procedure.type,
        procedure.parts.map((p) => [p.id, p.name, p.note]),
        procedure.swarm,
    ]);
    const max =
        card.querySelector<HTMLInputElement>("input[data-combat-field='max-hp']") ??
        slot?.querySelector<HTMLInputElement>("input[data-combat-field='max-hp']");
    if (max) max.readOnly = procedure.type === "swarm";
    if (panel?.dataset.key === key) {
        syncPartValues(panel, procedure);
        return;
    }
    panel = document.createElement("section");
    panel.className = "bi-combat-config";
    panel.dataset.key = key;
    panel.append(header("strong", procedure.type === "advanced" ? "Advanced combatant" : "Swarm"));
    if (procedure.type === "advanced") renderParts(setup, panel, procedure, false);
    if (procedure.swarm)
        panel.append(
            header(
                "p",
                `${procedure.swarm.formation} formation · ${displayFootprint(procedure.swarm.footprint)} · Bloodied at ${procedure.swarm.threshold} HP`,
            ),
        );
    mountEncounterCardState(card, "procedure", panel);
}
export { swarmStrength };
