/**
 * Coordinates Standard and Kaiju combat-state widgets with the active
 * encounter. Combat-state ownership stays in the respective feature modules;
 * this file responds to roster and turn-state lifecycle events.
 */

import { renderSetup, renderRunner, readProcedure } from "./combat/combatant-procedure-ui.js";
import {
    clearKaijuCombatState,
    ensureKaijuCombatSetup,
    initializeKaijuCombatState,
    pruneKaijuCombatStates,
    setKaijuCombatTurn,
    syncKaijuCombatState
} from "./combat/kaiju-combat-state";
import {
    activeCombatantIds
} from "./combat/combat-state-types";
import type {
    PreviewDetail,
    TurnStateDetail
} from "./combat/combat-state-types";
import { pruneReferenceUses } from "./combat/reference-resources.js";
import { pruneLegendaryActionStates, syncLegendaryActionState } from "./combat/legendary-actions";
import {
    findRunnerCard,
    installCombatStateStyles
} from "./combat/combat-ui";
import {
    clearStandardCombatState,
    ensureStandardCombatSetup,
    pruneStandardCombatStates,
    syncStandardCombatState
} from "./combat/standard-combat-state";
import {
    registerAfterRender,
    requestEnhancement
} from "./render-lifecycle";

let lastPreview: PreviewDetail | null = null;
let lastTurnState: TurnStateDetail | null = null;
let initialized = false;

/**
 * Coordinates combat-state modules without owning their implementation.
 *
 * Standard and Kaiju combat state are independent modules. This coordinator
 * routes setup/runner lifecycle events to the appropriate module.
 */
export function initializeCombatStateUi(): void {
    const root = document.getElementById("tool-root");
    if (!(root instanceof HTMLElement) || initialized) return;
    initialized = true;

    installCombatStateStyles(root);
    initializeKaijuCombatState(root);

    window.addEventListener("block-initiative:preview", event => {
        lastPreview = (event as CustomEvent<PreviewDetail>).detail;
        requestEnhancement();
    });

    window.addEventListener("block-initiative:state", event => {
        const detail =
            (event as CustomEvent<TurnStateDetail>).detail;
        if (!detail) return;

        lastTurnState = detail;
        const activeBlock =
            detail.response.blocks.find(
                block =>
                    block.id
                    === detail.response.activeBlockId);
        const turnAnchor =
            detail.request?.advanceCount === 0
            && detail.request
                .resumeActiveCombatantId
                ? detail.request
                    .resumeActiveCombatantId
                : activeBlock?.memberOrder[0] ?? null;

        setKaijuCombatTurn(
            detail.response.round,
            turnAnchor,
            root);
        requestEnhancement();
    });

    registerAfterRender("combat-state", 30, () => {
        enhanceCombatSetup(root);
        syncRunnerCombatState(root);
    });
}

function enhanceCombatSetup(root: HTMLElement): void {
    const cards = Array.from(
        root.querySelectorAll<HTMLElement>(".bi-entry[data-id]"));
    const activeIds = new Set(
        cards
            .map(card => card.dataset.id ?? "")
            .filter(Boolean));
    pruneStandardCombatStates(activeIds);
    pruneKaijuCombatStates(activeIds);
    pruneLegendaryActionStates(activeIds);
    pruneReferenceUses(activeIds);

    for (const card of cards) {
        const combatantId = card.dataset.id;
        const typeSelect =
            card.querySelector<HTMLSelectElement>("[data-field='block-type']");
        if (!combatantId || !typeSelect) continue;

        installBlockTypeListener(card, typeSelect);

        if (typeSelect.value === "kaiju") {
            card.querySelector("[data-role='combatant-procedure']")?.remove();
            clearStandardCombatState(combatantId);
            ensureKaijuCombatSetup(card, combatantId, root);
            continue;
        }

        if ((card.dataset.alliance ?? "") !== "players") {
            ensureStandardCombatSetup(card, combatantId);
            const editing = Boolean(card.closest("[data-role='setup']")?.querySelector("[data-role='running-edit-note']:not([hidden])"));
            card.dataset.procedureLocked = String(editing && Boolean(lastTurnState?.request?.combatants?.some(member => member.id === combatantId)));
            renderSetup(card);
            // A specialised damage procedure does not change initiative grouping
            // or the creature's generic Advanced combatant type.
            const chaos = readProcedure(card).profile === "chaos";
            const health = card.querySelector<HTMLElement>("[data-combat-setup='standard']");
            if (health) health.hidden = chaos;
            if (chaos) ensureKaijuCombatSetup(card, combatantId, root, true);
            else {
                card.querySelector("[data-combat-setup='kaiju']")?.remove();
                clearKaijuCombatState(combatantId);
            }
            continue;
        }

        // Unlinked or campaign-linked PCs can optionally have encounter-local
        // HP too. This tracker does not write back to a character sheet.
        clearKaijuCombatState(combatantId);
        ensureStandardCombatSetup(card, combatantId);
    }
}

function installBlockTypeListener(
    card: HTMLElement,
    typeSelect: HTMLSelectElement
): void {
    if (typeSelect.dataset.combatListener === "true") return;

    typeSelect.dataset.combatListener = "true";
    typeSelect.addEventListener("change", () => {
        card.querySelector("[data-combat-setup]")?.remove();
        requestEnhancement();
    });
}

function syncRunnerCombatState(root: HTMLElement): void {
    if (!lastPreview || !lastTurnState) return;

    const activeCombatants = activeCombatantIds(lastTurnState);
    for (const combatant of lastPreview.response.orderedCombatants) {
        const card = findRunnerCard(root, combatant.id);
        if (!card) continue;

        const isActive = activeCombatants.has(combatant.id);
        const setup = Array.from(root.querySelectorAll<HTMLElement>(".bi-entry[data-id]")).find(entry=>entry.dataset.id===combatant.id);
        const chaos = combatant.blockType === "kaiju" || readProcedure(setup ?? null).profile === "chaos";
        syncStandardCombatState(card, combatant, isActive, !chaos);
        syncKaijuCombatState(root, card, combatant, isActive, chaos);
        syncLegendaryActionState(card, combatant);
        if(setup && combatant.blockType==="standard")renderRunner(setup,card);
    }
}
