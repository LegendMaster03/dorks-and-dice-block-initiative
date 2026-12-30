/**
 * Maintains ordinary combatant hit-point tracker state and related controls.
 * Lifecycle helpers remove stale state when combatants leave the encounter.
 */

import {
    NON_NEGATIVE_TRACKER_LIMITS,
    TRACKER_LIMITS
} from "../numeric-input-limits";
import {
    getEncounterCardSlot,
    mountEncounterCardState,
    removeEncounterCardState
} from "../encounter-card-renderer";
import {
    actionButton,
    amountField,
    numberField,
    statusBadge
} from "./combat-ui";
import type { PreviewCombatant } from "./combat-state-types";

type StandardState = {
    maxHp: number | null;
    currentHp: number | null;
    temporaryHp: number | null;
};

const standardStates = new Map<string, StandardState>();

export function clearStandardCombatState(combatantId: string): void {
    standardStates.delete(combatantId);
}

export function pruneStandardCombatStates(
    activeCombatantIds: ReadonlySet<string>
): void {
    for (const combatantId of standardStates.keys()) {
        if (!activeCombatantIds.has(combatantId)) {
            standardStates.delete(combatantId);
        }
    }
}

export function ensureStandardCombatSetup(
    card: HTMLElement,
    combatantId: string
): void {
    if (card.querySelector("[data-combat-setup='standard']")) return;
    card.querySelector("[data-combat-setup]")?.remove();

    const state = standardStates.get(combatantId) ?? {
        maxHp: null,
        currentHp: null,
        temporaryHp: null
    };
    standardStates.set(combatantId, state);

    const panel = document.createElement("section");
    panel.className = "bi-combat-config";
    panel.dataset.combatSetup = "standard";
    const heading=card.dataset.alliance==="players"?"Player encounter health":card.dataset.alliance==="enemies"?"Enemy health":"Encounter health";
    panel.innerHTML = `<strong>${heading}</strong><div class="bi-note">Optional encounter-local HP; does not update a character sheet.</div><div class="bi-combat-grid mt-2"></div>`;

    const grid = panel.querySelector<HTMLElement>(".bi-combat-grid")!;
    grid.append(
        numberField(
            "Max HP",
            state.maxHp,
            value => {
                const oldMax = state.maxHp;
                state.maxHp = value;
                if (state.currentHp === null
                    || state.currentHp === oldMax) {
                    state.currentHp = value;
                }
            },
            "max-hp",
            NON_NEGATIVE_TRACKER_LIMITS),
        numberField(
            "Current HP",
            state.currentHp,
            value => { state.currentHp = value; },
            "current-hp"),
        numberField("Temporary HP", state.temporaryHp, value => { state.temporaryHp = value; },
            "temporary-hp", NON_NEGATIVE_TRACKER_LIMITS)
    );
    card.append(panel);
}

/** The roster is a second view of the same tracked health, not a snapshot
 * of starting HP. Refresh it when the DM returns to setup from combat. */
export function syncStandardSetupHealth(card: HTMLElement, combatantId: string): void {
    const state = standardStates.get(combatantId);
    const panel = card.querySelector<HTMLElement>("[data-combat-setup='standard']");
    if (!state || !panel) return;
    const { maxHp, currentHp, temporaryHp } = state;
    for (const [field, value] of [["max-hp", maxHp], ["current-hp", currentHp], ["temporary-hp", temporaryHp]] as const) {
        const input = panel.querySelector<HTMLInputElement>(`input[data-combat-field='${field}']`);
        if (!input || input.value === (value === null ? "" : String(value))) continue;
        input.value = value === null ? "" : String(value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
    }
}

export function syncStandardCombatState(
    card: HTMLElement,
    combatant: PreviewCombatant,
    isActive: boolean
): void {
    const usesStandardHealth =
        combatant.blockType === "standard";

    if (!usesStandardHealth) {
        removeEncounterCardState(card, "health");
        return;
    }

    let healthRow = getEncounterCardSlot(card, "state")?.querySelector<HTMLElement>(":scope > [data-card-state=\'health\']") ?? null;
    if (!healthRow) {
        healthRow = renderHealthRow(combatant, isActive);
        healthRow.classList.add("bi-integrated-health");
    } else {
        healthRow.classList.toggle("active", isActive);
    }

    mountEncounterCardState(card, "health", healthRow);
}

function renderHealthRow(
    combatant: PreviewCombatant,
    active: boolean
): HTMLElement {
    const state = standardStates.get(combatant.id) ?? {
        maxHp: null,
        currentHp: null,
        temporaryHp: null
    };
    standardStates.set(combatant.id, state);

    const row = document.createElement("article");
    row.className = `bi-health-row${active ? " active" : ""}`;
    row.dataset.combatantId = combatant.id;

    const head = document.createElement("div");
    head.className = "bi-row";
    const name = document.createElement("strong");
    name.textContent = combatant.name;
    const status = document.createElement("div");
    status.className = "bi-statuses";
    paintHpStatus(status, state);
    head.append(name, status);
    row.append(head);

    const controls = document.createElement("div");
    controls.className = "bi-combat-controls";
    controls.append(
        numberField("Current HP", state.currentHp, value => {
            state.currentHp = value;
            paintHpStatus(status, state);
        }, "current-hp"),
        numberField(
            "Max HP",
            state.maxHp,
            value => {
                state.maxHp = value;
                if (state.currentHp === null) {
                    state.currentHp = value;
                }
                paintHpStatus(status, state);
            },
            "max-hp",
            NON_NEGATIVE_TRACKER_LIMITS),
        numberField("Temporary HP", state.temporaryHp, value => {
            state.temporaryHp = value;
            paintHpStatus(status, state);
        }, "temporary-hp", NON_NEGATIVE_TRACKER_LIMITS)
    );

    const amount = amountField();
    controls.append(
        amount.wrapper,
        actionButton("Damage", "btn-outline-secondary", () => {
            const absorbed = Math.min(state.temporaryHp ?? 0, amount.value());
            if (absorbed > 0) state.temporaryHp = (state.temporaryHp ?? 0) - absorbed;
            state.currentHp = Math.max(
                TRACKER_LIMITS.min,
                (state.currentHp ?? state.maxHp ?? 0) - (amount.value() - absorbed));
            paintHpStatus(status, state);
        }),
        actionButton("Heal", "btn-outline-secondary", () => {
            const next = Math.min(
                TRACKER_LIMITS.max,
                (state.currentHp ?? 0)
                + amount.value());
            state.currentHp = state.maxHp === null
                ? next
                : Math.min(next, state.maxHp);
            paintHpStatus(status, state);
        })
    );

    row.append(controls);
    return row;
}

function paintHpStatus(
    container: HTMLElement,
    state: StandardState
): void {
    container.replaceChildren();

    const current = state.currentHp ?? state.maxHp;
    if (current === null) {
        container.append(statusBadge("HP not configured"));
        return;
    }

    container.append(statusBadge(
        state.maxHp === null ? `HP ${current}` : `HP ${current} / ${state.maxHp}`,
        current <= 0));

    if (current <= 0) {
        container.append(
            statusBadge("At or below 0 HP", true));
    }
}
