/**
 * Browser-owned Kaiju tracker state and UI. Raw values, table overrides, and
 * per-turn damage are persisted locally; derived outcomes are requested from
 * the Kaiju evaluation endpoint instead of recalculated in the client.
 */

import {
    getEncounterCardSlot,
    mountEncounterCardState,
    removeEncounterCardState
} from "../encounter-card-renderer";
import {
    NON_NEGATIVE_TRACKER_LIMITS,
    POSITIVE_TRACKER_LIMITS,
    TRACKER_LIMITS
} from "../numeric-input-limits";
import { setEncounterRunnerMutationLock } from "../application/runner-session-events.js";
import { manualTextRolls } from "../roster/manual-reference-paste.js";
import { createRollResult, referenceRollButton } from "./reference-display.js";
import { requestEnhancement } from "../render-lifecycle";
import {
    actionButton,
    amountField,
    checkField,
    findRunnerCard,
    numberField,
    overrideBool,
    overrideField,
    statusBadge,
    textField,
    textareaField
} from "./combat-ui";
import type { OverrideValue } from "./combat-ui";
import type { PreviewCombatant } from "./combat-state-types";

type AreaState = {
    id: string;
    name: string;
    maxHp: number | null;
    currentHp: number | null;
    targetable: boolean;
    exploitationEffect: string;
    targetingReference: string;
    exploitedOverride: OverrideValue;
};

type KaijuState = {
    chaosMax: number | null;
    chaosCurrent: number | null;
    finishingBlowTarget: number | null;
    finishingBlowDamageThisTurn: number;
    finishingBlowDamageByTurn: Map<string, number>;
    behaviourPhase: string;
    procedureReference: string;
    defeatReference: string;
    areas: AreaState[];
    rampageOverride: OverrideValue;
    deathThroesOverride: OverrideValue;
    defeatedOverride: OverrideValue;
    defeatedRound: number | null;
};

type KaijuEvaluation = {
    rampageActive: boolean;
    deathThroesActive: boolean;
    finishingBlowReady: boolean;
    finishingBlowMet: boolean;
    defeated: boolean;
    vulnerableAreas: Array<{ id: string; exploited: boolean }>;
};

export type KaijuRuntimeMetadata = {
    chaosCurrent: number | null;
    chaosMax: number | null;
    behaviourPhase: string;
    finishingBlowTarget: number | null;
    finishingBlowDamageThisTurn: number;
    finishingBlowDamageByTurn: Record<string, number>;
    defeatedRound: number | null;
    areas: Array<{
        name: string;
        currentHp: number | null;
        maxHp: number | null;
        targetable: boolean;
        exploitationEffect: string;
        targetingReference?: string;
        exploitedOverride?: OverrideValue;
    }>;
    rampageOverride?: OverrideValue;
    deathThroesOverride?: OverrideValue;
    defeatedOverride?: OverrideValue;
};

const kaijuStates = new Map<string, KaijuState>();
const evaluations = new Map<string, KaijuEvaluation>();
const evaluationErrors = new Map<string, string>();
const evaluating = new Set<string>();
const evaluationRevisions = new Map<string, number>();
const refreshAfterEvaluation = new Set<string>();

let resolvedEvaluateUrl: string | null = null;
let resolvingEvaluateUrl: Promise<string> | null = null;
let currentRound: number | null = null;
let currentTurnKey: string | null = null;

export function initializeKaijuCombatState(root: HTMLElement): void {
    void getEvaluateUrl(root).catch(() => {
        // A transient Tool Host context failure is retried on the next evaluation.
    });
}

export function setKaijuCombatTurn(
    round: number,
    turnAnchorId: string | null,
    root: HTMLElement
): void {
    currentRound = round;
    const nextTurnKey =
        turnAnchorId
            ? turnKey(round, turnAnchorId)
            : null;

    if (nextTurnKey === currentTurnKey) return;

    const previousTurnKey = currentTurnKey;
    currentTurnKey = nextTurnKey;
    let changed = false;

    for (const [combatantId, state] of kaijuStates) {
        if (previousTurnKey) {
            state.finishingBlowDamageByTurn.set(
                previousTurnKey,
                state.finishingBlowDamageThisTurn);
        }

        const nextDamage =
            nextTurnKey
                ? state.finishingBlowDamageByTurn.get(
                    nextTurnKey)
                    ?? 0
                : 0;

        if (state.finishingBlowDamageThisTurn
            !== nextDamage) {
            state.finishingBlowDamageThisTurn =
                nextDamage;
            changed = true;
        }

        if (canEvaluateKaiju(state)) {
            void evaluateKaiju(
                combatantId,
                state,
                root,
                true);
        }
    }

    if (changed) notifyCombatStateChanged();
}

export function clearKaijuCombatState(combatantId: string): void {
    const hasInFlightEvaluation =
        evaluating.has(combatantId);

    kaijuStates.delete(combatantId);
    evaluations.delete(combatantId);
    evaluationErrors.delete(combatantId);
    refreshAfterEvaluation.delete(combatantId);

    if (hasInFlightEvaluation) {
        evaluationRevisions.set(
            combatantId,
            (evaluationRevisions.get(combatantId) ?? 0) + 1);
    } else {
        evaluationRevisions.delete(combatantId);
    }
}

export function pruneKaijuCombatStates(
    activeCombatantIds: ReadonlySet<string>
): void {
    for (const combatantId of kaijuStates.keys()) {
        if (!activeCombatantIds.has(combatantId)) {
            clearKaijuCombatState(combatantId);
        }
    }
}

export function readKaijuRuntimeMetadata(
    combatantId: string
): KaijuRuntimeMetadata | null {
    const state = kaijuStates.get(combatantId);
    return state
        ? {
            chaosCurrent: state.chaosCurrent,
            chaosMax: state.chaosMax,
            behaviourPhase: state.behaviourPhase,
            finishingBlowTarget:
                state.finishingBlowTarget,
            finishingBlowDamageThisTurn:
                state.finishingBlowDamageThisTurn,
            finishingBlowDamageByTurn:
                Object.fromEntries(
                    state.finishingBlowDamageByTurn),
            defeatedRound: state.defeatedRound,
            rampageOverride: state.rampageOverride,
            deathThroesOverride: state.deathThroesOverride,
            defeatedOverride: state.defeatedOverride,
            areas: state.areas.map(area => ({
                name: area.name,
                currentHp: area.currentHp,
                maxHp: area.maxHp,
                targetable: area.targetable,
                exploitationEffect: area.exploitationEffect,
                targetingReference: area.targetingReference,
                exploitedOverride: area.exploitedOverride
            }))
        }
        : null;
}

export function restoreKaijuRuntimeMetadata(
    combatantId: string,
    metadata: KaijuRuntimeMetadata
): void {
    const state = kaijuStates.get(combatantId);
    if (!state) return;

    state.chaosCurrent =
        metadata.chaosCurrent;
    state.chaosMax =
        metadata.chaosMax;
    state.behaviourPhase =
        metadata.behaviourPhase;
    state.finishingBlowTarget =
        metadata.finishingBlowTarget;
    state.areas =
        metadata.areas.map((area, index) => {
            const existing =
                state.areas[index]
                ?? newArea(index + 1);
            existing.name = area.name;
            existing.currentHp =
                area.currentHp;
            existing.maxHp =
                area.maxHp;
            existing.targetable =
                area.targetable;
            existing.exploitationEffect =
                area.exploitationEffect ?? "";
            existing.targetingReference = area.targetingReference ?? "";
            if (area.exploitedOverride) existing.exploitedOverride = area.exploitedOverride;
            return existing;
        });

    state.finishingBlowDamageByTurn =
        new Map(
            Object.entries(
                metadata.finishingBlowDamageByTurn));
    state.finishingBlowDamageThisTurn =
        currentTurnKey
            ? state.finishingBlowDamageByTurn.get(
                currentTurnKey)
                ?? metadata.finishingBlowDamageThisTurn
            : metadata.finishingBlowDamageThisTurn;
    if (currentTurnKey
        && !state.finishingBlowDamageByTurn.has(
            currentTurnKey)) {
        state.finishingBlowDamageByTurn.set(
            currentTurnKey,
            state.finishingBlowDamageThisTurn);
    }
    state.defeatedRound = metadata.defeatedRound;
    if (metadata.rampageOverride) state.rampageOverride = metadata.rampageOverride;
    if (metadata.deathThroesOverride) state.deathThroesOverride = metadata.deathThroesOverride;
    if (metadata.defeatedOverride) state.defeatedOverride = metadata.defeatedOverride;
}

export function ensureKaijuCombatSetup(
    card: HTMLElement,
    combatantId: string,
    root: HTMLElement,
    optionalProfile = false
): void {
    if (card.querySelector("[data-combat-setup='kaiju']")) return;
    if (!optionalProfile) card.querySelector("[data-combat-setup]")?.remove();

    const state = kaijuStates.get(combatantId) ?? newKaijuState();
    kaijuStates.set(combatantId, state);

    const panel = document.createElement("section");
    panel.className = "bi-combat-config";
    panel.dataset.combatSetup = "kaiju";
    panel.innerHTML = `
<div><strong>Chaos and vulnerable areas</strong><div class="bi-note">Track a Chaos Threshold and separate vulnerable-area HP pools instead of normal HP.</div><div class="bi-note">Kaiju Fighting rules by Loot Tavern — <a href="https://www.patreon.com/posts/ryokos-kaiju-to-141132181" target="_blank" rel="noopener noreferrer">view the official Kaiju Fighting Lite rules</a>.</div></div>
<div class="bi-combat-grid three mt-2" data-role="kaiju-basics"></div><div class="bi-combat-grid" data-role="procedure-reference"></div>
<div class="bi-field mt-2"><label>Current behaviour / phase</label><input data-field="behaviour-phase" placeholder="Record the active Behaviour or phase"></div>
<div class="bi-row mt-3"><div><strong>Vulnerable Areas <span class="bi-muted">(weak points)</span></strong><div class="bi-note">Each has its own HP and can become targetable as Behaviours change.</div></div><button type="button" class="btn btn-sm btn-outline-secondary" data-action="add-area">+ Area</button></div>
<div class="bi-area-list" data-role="setup-areas"></div>
<details><summary>DM state overrides</summary><div class="bi-combat-grid three mt-2" data-role="overrides"></div></details>`;

    const basics = panel.querySelector<HTMLElement>("[data-role='kaiju-basics']")!;
    basics.append(
        numberField(
            "Chaos Threshold",
            state.chaosMax,
            value => {
                const oldMax = state.chaosMax;
                state.chaosMax = value;
                if (state.chaosCurrent === null
                    || state.chaosCurrent === oldMax) {
                    state.chaosCurrent = value;
                    syncCurrentDefault(basics, "chaos-current", value);
                }
                void evaluateKaiju(
                    combatantId,
                    state,
                    root,
                    false);
            },
            undefined,
            NON_NEGATIVE_TRACKER_LIMITS),
        numberField("Current Chaos", state.chaosCurrent, value => {
            state.chaosCurrent = value ?? state.chaosMax;
            if (value === null) syncCurrentDefault(basics, "chaos-current", state.chaosCurrent, true);
            void evaluateKaiju(combatantId, state, root, false);
        }, "chaos-current"),
        numberField(
            "Finishing Blow",
            state.finishingBlowTarget,
            value => {
                state.finishingBlowTarget = value;
                void evaluateKaiju(combatantId, state, root, false);
            },
            undefined,
            POSITIVE_TRACKER_LIMITS)
    );

    panel.querySelector<HTMLElement>("[data-role='procedure-reference']")!.append(
        textareaField("Encounter procedure and identification", state.procedureReference, value => { state.procedureReference = value; }),
        textareaField("Defeat and aftermath timing", state.defeatReference, value => { state.defeatReference = value; })
    );

    basics.querySelector<HTMLInputElement>("input[data-combat-field='chaos-current']")?.addEventListener("blur", () => {
        syncCurrentDefault(basics, "chaos-current", state.chaosCurrent);
    });
    const phase = panel.querySelector<HTMLInputElement>("[data-field='behaviour-phase']")!;
    phase.value = state.behaviourPhase;
    phase.addEventListener("input", () => {
        state.behaviourPhase = phase.value.trim();
    });

    const overrides = panel.querySelector<HTMLElement>("[data-role='overrides']")!;
    overrides.append(
        overrideField("Rampage", state.rampageOverride, value => {
            state.rampageOverride = value;
            void evaluateKaiju(combatantId, state, root, false);
        }),
        overrideField("Death Throes", state.deathThroesOverride, value => {
            state.deathThroesOverride = value;
            void evaluateKaiju(combatantId, state, root, false);
        }),
        overrideField("Defeated", state.defeatedOverride, value => {
            state.defeatedOverride = value;
            void evaluateKaiju(combatantId, state, root, false);
        })
    );

    const areaList = panel.querySelector<HTMLElement>("[data-role='setup-areas']")!;
    const renderAreas = () =>
        renderSetupAreas(areaList, state, combatantId, root, renderAreas);

    panel.querySelector<HTMLButtonElement>("[data-action='add-area']")!.onclick = () => {
        state.areas.push(newArea(state.areas.length + 1));
        renderAreas();
    };

    renderAreas();
    card.append(panel);
    void evaluateKaiju(combatantId, state, root, false);
}

/** Refresh setup from authoritative runtime values before editing the roster. */
export function syncKaijuSetup(card: HTMLElement, id: string, root: HTMLElement): void {
    if (!kaijuStates.has(id)) return;
    const prior = card.querySelector("[data-combat-setup='kaiju']");
    if (!prior) return;
    prior.remove();
    ensureKaijuCombatSetup(card, id, root, !!card.querySelector("[data-combat-setup='standard']"));
}

export function syncKaijuCombatState(
    root: HTMLElement,
    card: HTMLElement,
    combatant: PreviewCombatant,
    isActive: boolean,
    enabled = combatant.blockType === "kaiju"
): void {
    if (!enabled) {
        removeEncounterCardState(card, "kaiju");
        delete card.dataset.chaosSummary;
        delete card.dataset.chaosCompact;
        return;
    }

    const state = kaijuStates.get(combatant.id) ?? newKaijuState();
    kaijuStates.set(combatant.id, state);

    let panel = getEncounterCardSlot(card, "state")?.querySelector<HTMLElement>(":scope > [data-card-state=\'kaiju\']") ?? null;

    if (!panel) {
        panel = renderKaiju(
            combatant.id,
            state,
            isActive,
            root);
        panel.classList.add("bi-integrated-kaiju");
    } else {
        panel.classList.toggle("active", isActive);
    }

    mountEncounterCardState(card, "kaiju", panel);
    const result = evaluations.get(combatant.id);
    const current = state.chaosCurrent === null ? "—" : String(state.chaosCurrent);
    const maximum = state.chaosMax === null ? "—" : String(state.chaosMax);
    const count = result?.vulnerableAreas.filter(area => area.exploited).length ?? 0;
    const status = result?.defeated ? " · Defeated" : result?.deathThroesActive ? " · Death Throes" : result?.rampageActive ? " · Rampage" : "";
    card.dataset.chaosSummary = `${current}/${maximum} · ${count}/${state.areas.length} exploited${status}`;
    card.dataset.chaosCompact = result?.defeated ? "Defeated" : `${current}/${maximum}${result?.deathThroesActive ? " · Finish" : ""}`;

    if (canEvaluateKaiju(state) && !evaluations.has(combatant.id)) {
        if (evaluating.has(combatant.id)) refreshAfterEvaluation.add(combatant.id);
        else if (!evaluationErrors.has(combatant.id)) void evaluateKaiju(combatant.id, state, root, true);
    }
}

function syncCurrentDefault(scope: HTMLElement, key: string, value: number | null, preserveActiveEdit = false): void {
    const input = scope.querySelector<HTMLInputElement>(`input[data-combat-field='${key}']`);
    if (input && (!preserveActiveEdit || input !== document.activeElement)) input.value = value === null ? "" : String(value);
}

function renderSetupAreas(
    list: HTMLElement,
    state: KaijuState,
    kaijuId: string,
    root: HTMLElement,
    rerender: () => void
): void {
    list.replaceChildren();

    for (const area of state.areas) {
        const row = document.createElement("article");
        row.className = "bi-area-row";
        row.innerHTML =
            `<div class="bi-combat-grid three"></div><div class="bi-combat-controls"></div>`;

        const grid = row.querySelector<HTMLElement>(".bi-combat-grid")!;
        grid.append(
            textField("Name", area.name, value => {
                area.name = value || "Vulnerable Area";
                void evaluateKaiju(kaijuId, state, root, false);
            }),
            numberField(
                "Max HP",
                area.maxHp,
                value => {
                    const oldMax = area.maxHp;
                    area.maxHp = value;
                    if (area.currentHp === null
                        || area.currentHp === oldMax) {
                        area.currentHp = value;
                        syncCurrentDefault(grid, "area-current", value);
                    }
                    void evaluateKaiju(
                        kaijuId,
                        state,
                        root,
                        false);
                },
                undefined,
                NON_NEGATIVE_TRACKER_LIMITS),
            numberField("Current HP", area.currentHp, value => {
                area.currentHp = value ?? area.maxHp;
                if (value === null) syncCurrentDefault(grid, "area-current", area.currentHp, true);
                void evaluateKaiju(kaijuId, state, root, false);
            }, "area-current"),
            textareaField("Effect when exploited", area.exploitationEffect, value => {
                area.exploitationEffect = value;
            }),
            textareaField("Targeting and defenses", area.targetingReference, value => { area.targetingReference = value; })
        );

        grid.querySelector<HTMLInputElement>("input[data-combat-field='area-current']")?.addEventListener("blur", () => {
            syncCurrentDefault(grid, "area-current", area.currentHp);
        });
        const controls = row.querySelector<HTMLElement>(".bi-combat-controls")!;
        controls.append(
            checkField("Targetable now", area.targetable, value => {
                area.targetable = value;
                void evaluateKaiju(kaijuId, state, root, false);
            }),
            overrideField("Exploited", area.exploitedOverride, value => {
                area.exploitedOverride = value;
                void evaluateKaiju(kaijuId, state, root, false);
            }),
            actionButton("Remove", "btn-outline-danger", () => {
                state.areas = state.areas.filter(
                    candidate => candidate.id !== area.id);
                rerender();
                void evaluateKaiju(kaijuId, state, root, false);
            })
        );

        list.append(row);
    }

    requestEnhancement();
}

function renderKaiju(
    id: string,
    state: KaijuState,
    active: boolean,
    root: HTMLElement
): HTMLElement {
    const panel = document.createElement("section");
    panel.className = `bi-kaiju-panel bi-grid${active ? " active" : ""}`;
    panel.dataset.combatantId = id;

    const evaluation = evaluations.get(id);
    const evaluationError = evaluationErrors.get(id);

    const head = document.createElement("div");
    head.className = "bi-row";

    const title = document.createElement("div");
    const phase = document.createElement("div");
    phase.className = "bi-muted";
    phase.textContent = state.behaviourPhase
        ? `Behaviour / phase: ${state.behaviourPhase}`
        : "Behaviour / phase not recorded";

    const source = document.createElement("div");
    source.className = "bi-note";
    source.innerHTML =
        `Kaiju Fighting rules by Loot Tavern — <a href="https://www.patreon.com/posts/ryokos-kaiju-to-141132181" target="_blank" rel="noopener noreferrer">view the official Kaiju Fighting Lite rules</a>.`;

    const behaviourEditor = textField(
        "Current behaviour / phase",
        state.behaviourPhase,
        value => {
            state.behaviourPhase = value;
            phase.textContent = value
                ? `Behaviour / phase: ${value}`
                : "Behaviour / phase not recorded";
            notifyCombatStateChanged();
        });
    behaviourEditor.classList.add("bi-behaviour-editor");
    title.append(behaviourEditor, phase, source);

    const statuses = document.createElement("div");
    statuses.className = "bi-statuses";
    paintKaijuStatuses(statuses, evaluation, evaluationError);
    head.append(title, statuses);
    panel.append(head);
    const jump = document.createElement("nav");
    jump.className = "bi-area-navigation";
    jump.setAttribute("aria-label", "Advanced damage pools");
    function jumpTo(target: HTMLElement): void {
        const inspector = panel.closest<HTMLElement>(".bi-combatant-inspector");
        const toolbar = inspector?.querySelector<HTMLElement>(".bi-inspector-toolbar");
        if (inspector && getComputedStyle(inspector).overflowY === "auto" && inspector.scrollHeight > inspector.clientHeight) {
            const top = target.getBoundingClientRect().top - inspector.getBoundingClientRect().top
                + inspector.scrollTop - (toolbar?.offsetHeight ?? 0) - 8;
            inspector.scrollTo({ top: Math.max(0, top) });
        } else target.scrollIntoView({ block: "start" });
    }
    panel.append(jump);
    if (state.procedureReference) {
        const reference = document.createElement("div");
        reference.className = "bi-area-reference";
        reference.textContent = state.procedureReference;
        panel.append(reference);
    }

    const chaos = document.createElement("section");
    chaos.innerHTML =
        `<strong>Chaos Threshold</strong><div class="bi-note">Damage outside a Vulnerable Area reduces this pool. Reaching 0 normally triggers Rampage.</div>`;

    const meter = document.createElement("div");
    meter.className = "bi-chaos";
    const fill = document.createElement("span");
    fill.style.width = `${chaosPercent(state)}%`;
    meter.append(fill);
    chaos.append(meter);

    const chaosControls = document.createElement("div");
    chaosControls.className = "bi-combat-controls";
    chaosControls.append(
        numberField("Current", state.chaosCurrent, value => {
            state.chaosCurrent = value;
            void evaluateKaiju(id, state, root, true);
        }),
        numberField(
            "Maximum",
            state.chaosMax,
            value => {
                state.chaosMax = value;
                if (state.chaosCurrent === null) {
                    state.chaosCurrent = value;
                }
                void evaluateKaiju(
                    id,
                    state,
                    root,
                    true);
            },
            undefined,
            NON_NEGATIVE_TRACKER_LIMITS)
    );

    const chaosAmount = amountField();
    chaosControls.append(
        chaosAmount.wrapper,
        actionButton("Damage", "btn-outline-secondary", () => {
            state.chaosCurrent = Math.max(
                TRACKER_LIMITS.min,
                (state.chaosCurrent
                    ?? state.chaosMax
                    ?? 0)
                - chaosAmount.value());
            void evaluateKaiju(id, state, root, true);
        }),
        actionButton("Restore", "btn-outline-secondary", () => {
            const next = Math.min(
                TRACKER_LIMITS.max,
                (state.chaosCurrent ?? 0)
                + chaosAmount.value());
            state.chaosCurrent = state.chaosMax === null
                ? next
                : Math.min(next, state.chaosMax);
            void evaluateKaiju(id, state, root, true);
        })
    );

    chaos.append(chaosControls);
    panel.append(chaos);
    jump.append(actionButton("Chaos", "btn-outline-secondary", () => jumpTo(chaos)));

    const areaSection = document.createElement("section");
    areaSection.innerHTML =
        `<strong>Vulnerable Areas</strong><div class="bi-note">Weak points have separate HP pools and can become targetable as Behaviours change.</div>`;

    const areaList = document.createElement("div");
    areaList.className = "bi-area-list";

    for (const area of state.areas) {
        const derived = evaluation?.vulnerableAreas.find(
            candidate => candidate.id === area.id);

        const row = document.createElement("article");
        row.className = "bi-area-row";

        const rowHead = document.createElement("div");
        rowHead.className = "bi-row";
        const areaName = document.createElement("strong");
        areaName.textContent = area.name;

        const flags = document.createElement("div");
        flags.className = "bi-statuses";
        flags.append(statusBadge(
            area.targetable ? "Targetable" : "Not targetable"));
        if (derived?.exploited) flags.append(statusBadge("Exploited", true));

        rowHead.append(areaName, flags);
        row.dataset.areaId = area.id;
        jump.append(actionButton(area.name, "btn-outline-secondary", () => jumpTo(row)));
        row.append(rowHead);
        if (area.targetingReference) {
            const reference = document.createElement("div");
            reference.className = "bi-area-reference";
            reference.textContent = area.targetingReference;
            row.append(reference);
        }

        const effectDetails = document.createElement("details");
        effectDetails.className = "bi-exploited-effect";
        effectDetails.open = derived?.exploited === true;
        const effectSummary = document.createElement("summary");
        effectSummary.textContent = area.exploitationEffect
            ? "Effect when exploited"
            : "Effect when exploited (not recorded)";
        const effectText = document.createElement("div");
        effectText.className = "bi-area-reference";
        effectText.textContent = area.exploitationEffect || "No effect recorded.";
        effectDetails.append(effectSummary, effectText);
        for (const roll of manualTextRolls(area.exploitationEffect)) {
            const result = createRollResult(document);
            effectDetails.append(referenceRollButton(document, area.name + " exploitation", roll, result, panel, true), result);
        }
        row.append(effectDetails);

        const controls = document.createElement("div");
        controls.className = "bi-combat-controls";
        controls.append(
            numberField("Current HP", area.currentHp, value => {
                area.currentHp = value;
                void evaluateKaiju(id, state, root, true);
            }),
            numberField(
                "Max HP",
                area.maxHp,
                value => {
                    area.maxHp = value;
                    if (area.currentHp === null) {
                        area.currentHp = value;
                    }
                    void evaluateKaiju(
                        id,
                        state,
                        root,
                        true);
                },
                undefined,
                NON_NEGATIVE_TRACKER_LIMITS)
        );

        const amount = amountField();
        controls.append(
            amount.wrapper,
            actionButton("Apply damage", "btn-outline-secondary", () => {
                area.currentHp = Math.max(
                    TRACKER_LIMITS.min,
                    (area.currentHp ?? area.maxHp ?? 0)
                        - amount.value());
                void evaluateKaiju(id, state, root, true);
            }),
            actionButton("Restore area", "btn-outline-secondary", () => {
                area.currentHp = Math.min(area.maxHp ?? TRACKER_LIMITS.max, (area.currentHp ?? 0) + amount.value());
                void evaluateKaiju(id, state, root, true);
            }),
            checkField("Targetable", area.targetable, value => {
                area.targetable = value;
                void evaluateKaiju(id, state, root, true);
            })
        );

        rowHead.after(controls);
        if (area.exploitedOverride !== "auto") flags.append(statusBadge("DM override"));
        const override = overrideField("Exploited override", area.exploitedOverride, value => {
            area.exploitedOverride = value;
            void evaluateKaiju(id, state, root, true);
        });
        const overrideDetails = document.createElement("details");
        const overrideSummary = document.createElement("summary");
        overrideSummary.textContent = area.exploitedOverride === "auto" ? "DM override" : "DM override active";
        overrideDetails.append(overrideSummary, override);
        row.append(overrideDetails);
        areaList.append(row);
    }

    areaSection.append(areaList);
    panel.append(areaSection);

    if (evaluation?.deathThroesActive || state.deathThroesOverride === "on") {
        const finishing = document.createElement("section");
        finishing.innerHTML =
            `<strong>Finishing Blow</strong><div class="bi-note">During Death Throes, melee attacks have advantage and the critical-hit threshold is reduced by 2 under this procedure. Record damage dealt in one turn against the Finishing Blow target.</div>`;

        const controls = document.createElement("div");
        controls.className = "bi-combat-controls";
        controls.append(
            numberField(
                "Target",
                state.finishingBlowTarget,
                value => {
                    state.finishingBlowTarget = value;
                    void evaluateKaiju(id, state, root, true);
                },
                undefined,
                POSITIVE_TRACKER_LIMITS),
            numberField(
                "Damage this turn",
                state.finishingBlowDamageThisTurn,
                value => {
                    setFinishingBlowDamage(
                        state,
                        value ?? 0);
                    void evaluateKaiju(id, state, root, true);
                },
                undefined,
                NON_NEGATIVE_TRACKER_LIMITS),
            actionButton("Reset turn damage", "btn-outline-secondary", () => {
                setFinishingBlowDamage(state, 0);
                void evaluateKaiju(id, state, root, true);
            })
        );

        const hit = amountField();
        controls.append(hit.wrapper, actionButton("Add finishing damage", "btn-outline-secondary", () => {
            setFinishingBlowDamage(state, Math.min(TRACKER_LIMITS.max, state.finishingBlowDamageThisTurn + hit.value()));
            void evaluateKaiju(id, state, root, true);
        }));
        finishing.append(controls);
        panel.append(finishing);
        jump.append(actionButton("Finishing Blow", "btn-outline-secondary", () => jumpTo(finishing)));
    }

    const overrides = document.createElement("details");
    overrides.innerHTML = "<summary>DM state overrides</summary>";
    const overrideControls = document.createElement("div");
    overrideControls.className = "bi-combat-grid three";
    overrideControls.append(
        overrideField("Rampage", state.rampageOverride, value => { state.rampageOverride = value; void evaluateKaiju(id, state, root, true); }),
        overrideField("Death Throes", state.deathThroesOverride, value => { state.deathThroesOverride = value; void evaluateKaiju(id, state, root, true); }),
        overrideField("Defeated", state.defeatedOverride, value => { state.defeatedOverride = value; void evaluateKaiju(id, state, root, true); })
    );
    overrides.append(overrideControls);
    panel.append(overrides);
    if (evaluation?.defeated) {
        const note = document.createElement("div");
        note.className = "bi-message bi-warning";
        const defeat = state.defeatedRound === null ? "Combatant defeated." : `Combatant defeated in round ${state.defeatedRound}.`;
        note.textContent = defeat + (state.defeatReference ? " " + state.defeatReference : " Resolve the encounter's aftermath at its specified timing.");
        note.style.whiteSpace = "pre-wrap";
        panel.append(note);
    }

    return panel;
}

/**
 * Increment the per-combatant revision for every requested evaluation.
 * One request may be in flight; completion starts a fresh evaluation if the
 * state changed while that request was pending.
 */
async function evaluateKaiju(
    id: string,
    state: KaijuState,
    root: HTMLElement,
    refreshCardAfterEvaluation: boolean
): Promise<void> {
    if (refreshCardAfterEvaluation) {
        notifyCombatStateChanged();
        if (currentTurnKey && state.defeatedRound === null && state.finishingBlowTarget !== null
            && state.finishingBlowDamageThisTurn >= state.finishingBlowTarget)
            setEncounterRunnerMutationLock("advanced-defeat:" + id, true);
    }
    const revision =
        (evaluationRevisions.get(id) ?? 0) + 1;
    evaluationRevisions.set(id, revision);
    if (refreshCardAfterEvaluation) {
        refreshAfterEvaluation.add(id);
    }

    if (evaluating.has(id)) return;
    await performLatestKaijuEvaluation(id, state, root);
}

async function performLatestKaijuEvaluation(
    id: string,
    state: KaijuState,
    root: HTMLElement
): Promise<void> {
    if (evaluating.has(id)) return;

    const revision = evaluationRevisions.get(id) ?? 0;
    if (!canEvaluateKaiju(state)) {
        setEncounterRunnerMutationLock("advanced-defeat:" + id, false);
        evaluations.delete(id);
        evaluationErrors.delete(id);
        if (refreshAfterEvaluation.delete(id)) {
            requestKaijuCardRefresh(root, id);
        }
        return;
    }

    evaluating.add(id);
    try {
        const url = await getEvaluateUrl(root);
        const response = await fetch(url, {
            method: "POST",
            signal: AbortSignal.timeout(10000),
            credentials: "same-origin",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json"
            },
            body: JSON.stringify({
                chaosThresholdCurrent: state.chaosCurrent,
                finishingBlowTarget:
                    state.finishingBlowTarget,
                finishingBlowDamageThisTurn:
                    state.finishingBlowDamageThisTurn,
                vulnerableAreas: state.areas.map(area => ({
                    id: area.id,
                    name: area.name,
                    currentHitPoints: area.currentHp ?? 0,
                    targetable: area.targetable,
                    exploitedOverride: overrideBool(area.exploitedOverride)
                })),
                rampageOverride: overrideBool(state.rampageOverride),
                deathThroesOverride: overrideBool(state.deathThroesOverride),
                defeatedOverride:
                    state.defeatedOverride === "auto"
                    && state.defeatedRound !== null
                        ? true
                        : overrideBool(state.defeatedOverride)
            })
        });

        if (!response.ok) {
            let detail =
                `Kaiju evaluation returned HTTP ${response.status}.`;
            try {
                const payload =
                    await response.json() as { error?: string };
                if (payload.error) detail = payload.error;
            } catch {
                // Keep the HTTP fallback for non-JSON responses.
            }

            if ((evaluationRevisions.get(id) ?? 0) === revision) {
                evaluations.delete(id);
                evaluationErrors.set(id, detail);
            }
            return;
        }

        const evaluation =
            await response.json() as KaijuEvaluation;
        if ((evaluationRevisions.get(id) ?? 0) !== revision) {
            return;
        }

        evaluations.set(id, evaluation);
        evaluationErrors.delete(id);

        if (evaluation.defeated
            && state.defeatedRound === null
            && currentRound !== null) {
            state.defeatedRound = currentRound;
            notifyCombatStateChanged();
        } else if (!evaluation.defeated
            && state.defeatedOverride === "off"
            && state.defeatedRound !== null) {
            state.defeatedRound = null;
            notifyCombatStateChanged();
        }
    } catch (error) {
        if ((evaluationRevisions.get(id) ?? 0) === revision) {
            evaluations.delete(id);
            evaluationErrors.set(
                id,
                error instanceof Error
                    ? error.message
                    : "Kaiju evaluation is unavailable.");
        }
    } finally {
        evaluating.delete(id);

        const currentState = kaijuStates.get(id);
        if (!currentState) {
            setEncounterRunnerMutationLock("advanced-defeat:" + id, false);
            refreshAfterEvaluation.delete(id);
            evaluationRevisions.delete(id);
            return;
        }

        if (currentState !== state
            || (evaluationRevisions.get(id) ?? 0) !== revision) {
            void performLatestKaijuEvaluation(
                id,
                currentState,
                root);
            return;
        }

        setEncounterRunnerMutationLock("advanced-defeat:" + id, false);
        if (refreshAfterEvaluation.delete(id) || findRunnerCard(root, id)) {
            requestKaijuCardRefresh(root, id);
        }
    }
}

async function getEvaluateUrl(
    root: HTMLElement
): Promise<string> {
    if (resolvedEvaluateUrl) return resolvedEvaluateUrl;

    resolvingEvaluateUrl ??=
        resolveEvaluateUrl(root)
            .then(url => {
                resolvedEvaluateUrl = url;
                return url;
            })
            .finally(() => {
                resolvingEvaluateUrl = null;
            });

    return await resolvingEvaluateUrl;
}

function notifyCombatStateChanged(): void {
    window.dispatchEvent(
        new CustomEvent(
            "block-initiative:combat-state-change"));
}

// Delay replacing a panel while one of its text inputs has focus. Otherwise
// an asynchronous evaluation could discard an active keyboard edit.
function requestKaijuCardRefresh(
    root: HTMLElement,
    combatantId: string
): void {
    queueMicrotask(() => {
        const card = findRunnerCard(root, combatantId);
        const panel = card
            ? getEncounterCardSlot(card, "state")?.querySelector<HTMLElement>(":scope > [data-card-state='kaiju']")
            : null;
        const active = document.activeElement;
        if (panel?.contains(active)
            && (active instanceof HTMLInputElement
                || active instanceof HTMLTextAreaElement)) {
            if (active.dataset.kaijuDeferredRefresh !== "true") {
                active.dataset.kaijuDeferredRefresh = "true";
                active.addEventListener("blur", () => {
                    // Let the pending pointer click finish before replacing controls.
                    window.setTimeout(() => requestKaijuCardRefresh(root, combatantId), 120);
                }, { once: true });
            }
            return;
        }
        panel?.remove();
        requestEnhancement();
    });
}

function canEvaluateKaiju(
    state: KaijuState
): state is KaijuState & { chaosCurrent: number } {
    return state.chaosCurrent !== null
        && state.areas.length > 0
        && state.areas.every(area =>
            area.currentHp !== null && Boolean(area.name.trim()));
}

function paintKaijuStatuses(
    container: HTMLElement,
    evaluation: KaijuEvaluation | undefined,
    evaluationError: string | undefined
): void {
    container.replaceChildren(statusBadge("Advanced", true));

    if (!evaluation) {
        const badge = statusBadge(
            evaluationError
                ? "Evaluation unavailable"
                : "State incomplete");
        if (evaluationError) badge.title = evaluationError;
        container.append(badge);
        return;
    }

    if (evaluation.rampageActive) {
        container.append(statusBadge("Rampage", true));
    }
    if (evaluation.deathThroesActive) {
        container.append(statusBadge("Death Throes", true));
    }
    if (evaluation.finishingBlowReady && !evaluation.finishingBlowMet) {
        container.append(statusBadge("Finishing Blow available"));
    }
    if (evaluation.finishingBlowMet) {
        container.append(statusBadge("Finishing Blow met", true));
    }
    if (evaluation.defeated) {
        container.append(statusBadge("Defeated", true));
    }
}

function newKaijuState(): KaijuState {
    return {
        chaosMax: null,
        chaosCurrent: null,
        finishingBlowTarget: null,
        finishingBlowDamageThisTurn: 0,
        finishingBlowDamageByTurn:
            new Map<string, number>(),
        behaviourPhase: "",
        procedureReference: "",
        defeatReference: "",
        areas: [newArea(1)],
        rampageOverride: "auto",
        deathThroesOverride: "auto",
        defeatedOverride: "auto",
        defeatedRound: null
    };
}

function setFinishingBlowDamage(
    state: KaijuState,
    damage: number
): void {
    state.finishingBlowDamageThisTurn = damage;
    if (currentTurnKey) {
        state.finishingBlowDamageByTurn.set(
            currentTurnKey,
            damage);
    }
    notifyCombatStateChanged();
}

function turnKey(
    round: number,
    turnAnchorId: string
): string {
    return `${round}:${turnAnchorId}`;
}

function newArea(index: number): AreaState {
    return {
        id: crypto.randomUUID(),
        name: `Vulnerable Area ${index}`,
        maxHp: null,
        currentHp: null,
        targetable: true,
        exploitationEffect: "",
        targetingReference: "",
        exploitedOverride: "auto"
    };
}

function chaosPercent(state: KaijuState): number {
    if (state.chaosMax === null
        || state.chaosMax <= 0
        || state.chaosCurrent === null) {
        return 0;
    }

    return Math.max(
        0,
        Math.min(100, (state.chaosCurrent / state.chaosMax) * 100));
}

async function resolveEvaluateUrl(root: HTMLElement): Promise<string> {
    const contextUrl = root.dataset.toolContextUrl;
    if (!contextUrl) return "/api/kaiju/evaluate";

    const response = await fetch(contextUrl, {
        credentials: "same-origin",
        headers: { Accept: "application/json" }
    });
    if (!response.ok) {
        throw new Error(`Tool Host context returned HTTP ${response.status}.`);
    }

    const context = await response.json() as { apiBaseUrl: string };
    return `${context.apiBaseUrl}/upstream/api/kaiju/evaluate`;
}
