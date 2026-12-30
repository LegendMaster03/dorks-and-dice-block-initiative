/**
 * Adds contextual actions, condition presentation, and initiative labels to
 * reusable runner cards. Enhancements are derived from active encounter
 * events; stateful combat data is owned by the corresponding feature modules.
 */

import { isOutOfCombat, participationChanged, setOutOfCombat, joinNextRound, scheduledArrival } from "./combatant-participation";
import { isEncounterRunnerMutationLocked } from "./application/runner-session-events";
import { getEncounterCardSlot, mountEncounterCardSlot } from "./encounter-card-renderer";
import { ensureRunnerConditionEditor } from "./conditions/condition-tracking-ui";
import { registerAfterRender, requestEnhancement } from "./render-lifecycle";

type CombatantPreview = {
    id: string;
    initiativeTotal: number;
    effectiveInitiative: number;
};

type PreviewDetail = {
    response: {
        orderedCombatants: CombatantPreview[];
    };
};

let initialized = false;
let lastPreview: PreviewDetail | null = null;

export function initializeEncounterCardAffordancesUi(): void {
    const root = document.getElementById("tool-root");
    if (!(root instanceof HTMLElement) || initialized) return;
    initialized = true;

    installStyles(root.ownerDocument);
    installDismissHandlers(root.ownerDocument);

    window.addEventListener("block-initiative:preview", event => {
        lastPreview = (event as CustomEvent<PreviewDetail>).detail ?? null;
        requestEnhancement();
    });

    registerAfterRender("encounter-card-affordances", 140, () => enhance(root));
}

function enhance(root: HTMLElement): void {
    const combatants = lastPreview?.response.orderedCombatants ?? [];
    const byId = new Map(combatants.map(combatant => [combatant.id, combatant]));

    for (const card of root.querySelectorAll<HTMLElement>(".bi-runner-member[data-combatant-id]")) {
        const combatantId = card.dataset.combatantId;
        if (!combatantId) continue;

        const combatant = byId.get(combatantId);
        if (combatant) ensureInitiativeDisplay(card, combatant);
        ensureContextMenu(root, card, combatantId);
        paintParticipation(card, combatantId);
        suppressDuplicateInitiativeFact(card);
        refreshConditionPresentation(card);
    }
}

function ensureInitiativeDisplay(card: HTMLElement, combatant: CombatantPreview): void {
    let display = card.querySelector<HTMLElement>(":scope > .bi-card-initiative");
    if (!display) {
        display = document.createElement("div");
        display.className = "bi-card-initiative";
    }
    mountEncounterCardSlot(card, "initiative", display);

    display.replaceChildren();
    const total = document.createElement("strong");
    total.className = "bi-card-initiative-total";
    total.textContent = formatNumber(combatant.initiativeTotal);

    display.append(total);
    display.title = combatant.effectiveInitiative !== combatant.initiativeTotal
        ? `Rolled initiative ${formatNumber(combatant.initiativeTotal)}; tactical-group position ${formatNumber(combatant.effectiveInitiative)}.`
        : `Rolled initiative ${formatNumber(combatant.initiativeTotal)}.`;
}

function ensureContextMenu(root: HTMLElement, card: HTMLElement, combatantId: string): void {
    let wrapper = card.querySelector<HTMLElement>(":scope > .bi-card-context-wrap");
    if (!wrapper) {
        wrapper = document.createElement("div");
        wrapper.className = "bi-card-context-wrap";

        const trigger = document.createElement("button");
        trigger.type = "button";
        trigger.className = "bi-card-context-trigger";
        trigger.dataset.action = "combatant-context-menu";
        trigger.textContent = "⋯";
        trigger.title = "Manage combatant";
        trigger.setAttribute("aria-label", "Manage combatant");
        trigger.setAttribute("aria-haspopup", "dialog");
        trigger.setAttribute("aria-expanded", "false");

        const menu = document.createElement("div");
        menu.className = "bi-card-context-menu";
        menu.dataset.combatantContextFor = combatantId;
        menu.setAttribute("role", "dialog");
        menu.setAttribute("aria-label", "Combatant controls");
        menu.hidden = true;

        const heading = document.createElement("strong");
        heading.className = "bi-card-context-heading";
        heading.textContent = "Conditions";
        const note = document.createElement("div");
        note.className = "bi-note";
        note.textContent = "Track conditions here. Block Initiative does not enforce condition effects.";
        const action = document.createElement("button");
        action.type = "button";
        action.className = "btn btn-sm btn-outline-secondary bi-participation-action";
        action.onclick = () => {
            if (isEncounterRunnerMutationLocked()) return;
            setOutOfCombat(combatantId, !isOutOfCombat(combatantId));
            closeAllCardMenus(card.ownerDocument);
            trigger.focus();
            window.dispatchEvent(new Event(participationChanged));
            window.dispatchEvent(new Event("block-initiative:combat-state-change"));
        };
        const arrival = document.createElement("button");
        arrival.type="button"; arrival.className="btn btn-sm btn-outline-secondary bi-arrival-action";
        arrival.textContent="Join next round";
        arrival.onclick=()=>{
            if(isEncounterRunnerMutationLocked())return;
            joinNextRound(combatantId);
            closeAllCardMenus(card.ownerDocument);
            trigger.focus();
            window.dispatchEvent(new Event(participationChanged));
            window.dispatchEvent(new Event("block-initiative:combat-state-change"));
        };
        menu.append(action, arrival, heading, note);

        trigger.onclick = event => {
            event.stopPropagation();
            const shouldOpen = menu.hidden;
            closeAllCardMenus(card.ownerDocument);
            menu.hidden = !shouldOpen;
            trigger.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
        };

        wrapper.append(trigger, menu);
    }
    mountEncounterCardSlot(card, "context", wrapper);

    const menu = wrapper.querySelector<HTMLElement>(":scope > .bi-card-context-menu");
    if (!menu) return;

    let conditionSection = menu.querySelector<HTMLElement>(":scope > .bi-card-context-conditions");
    if (!conditionSection) {
        conditionSection = document.createElement("section");
        conditionSection.className = "bi-card-context-conditions";
        menu.append(conditionSection);
    }

    const editor = ensureRunnerConditionEditor(root, combatantId);
    if (editor.parentElement !== conditionSection) {
        conditionSection.replaceChildren(editor);
    }
}

function paintParticipation(card: HTMLElement, id: string): void {
    const out = isOutOfCombat(id);
    const action = card.querySelector<HTMLButtonElement>(".bi-participation-action");
    const scheduled=scheduledArrival(id);
    if (action) action.textContent = scheduled ? "Join now" : out ? "Return to combat" : "Mark out of combat";
    const arrival=card.querySelector<HTMLButtonElement>(".bi-arrival-action");
    if(arrival)arrival.hidden=scheduled!==null;
    card.classList.toggle("bi-out-of-combat", out);
    const identity = card.querySelector<HTMLElement>("[data-card-slot='identity']");
    if (!identity) return;
    const existing = identity.querySelector(".bi-participation-marker");
    if (!out) {
        existing?.remove();
    } else {
        const badge=existing??document.createElement("span");
        badge.className="bi-participation-marker";
        badge.textContent=scheduled?"Joins round "+scheduled:"Out of combat";
        if(!existing)identity.append(badge);
    }
}

function refreshConditionPresentation(card: HTMLElement): void {
    const menu = card.querySelector<HTMLElement>(":scope > .bi-card-context-wrap > .bi-card-context-menu");
    if (!menu) return;

    const conditionButtons = Array.from(menu.querySelectorAll<HTMLButtonElement>(".bi-condition-chip"));
    for (const button of conditionButtons) {
        button.dataset.conditionTone = conditionTone(button.textContent ?? "");
    }

    let summary = card.querySelector<HTMLElement>(":scope > .bi-card-condition-summary");
    if (!summary) {
        summary = document.createElement("div");
        summary.className = "bi-card-condition-summary";
    }
    mountEncounterCardSlot(card, "condition-summary", summary);

    const signature = conditionButtons.map(button => `${button.dataset.conditionId}:${button.textContent}`).join("\u0000");
    if (summary.dataset.conditionSummarySignature === signature) return;
    summary.dataset.conditionSummarySignature = signature;
    const openMenu = () => {
        if (card.closest(".bi-stats-hidden")) return false;
        if (menu.hidden) card.querySelector<HTMLButtonElement>(".bi-card-context-trigger")?.click();
        return !menu.hidden;
    };
    const chips = conditionButtons.map(button => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "bi-card-condition-chip";
        chip.dataset.conditionTone = conditionTone(button.textContent ?? "");
        chip.textContent = button.textContent ?? "Condition";
        chip.title = "Manage this condition";
        chip.onclick = event => {
            event.stopPropagation();
            if (!openMenu()) return;
            const current = Array.from(menu.querySelectorAll<HTMLButtonElement>(".bi-condition-chip"))
                .find(candidate => candidate.dataset.conditionId === button.dataset.conditionId);
            if (current) {
                current.click();
                current.focus();
            }
        };
        return chip;
    });
    const add = document.createElement("button");
    add.type = "button";
    add.className = "bi-quick-condition-add";
    add.textContent = "+";
    add.title = "Track a condition";
    add.setAttribute("aria-label", `Add condition to ${card.querySelector(".bi-runner-member-identity strong")?.textContent ?? "combatant"}`);
    add.onclick = event => {
        event.stopPropagation();
        if (!openMenu()) return;
        menu.querySelector<HTMLButtonElement>(".bi-condition-add")?.click();
    };
    summary.replaceChildren(...chips, add);

}

function suppressDuplicateInitiativeFact(card: HTMLElement): void {
    for (const fact of getEncounterCardSlot(card, "quick-stats")?.querySelectorAll<HTMLElement>(".bi-quick-fact") ?? []) {
        if (/^Init\s/i.test(fact.textContent?.trim() ?? "")) fact.hidden = true;
    }
}

function conditionTone(label: string): "danger" | "warning" | "info" | "positive" | "neutral" {
    const value = label.toLowerCase();
    if (/(unconscious|paraly|petrif|stunn|poison|dying|dead)/.test(value)) return "danger";
    if (/(blind|charm|deafen|fright|grapple|incapacitat|prone|restrain|exhaust)/.test(value)) return "warning";
    if (/(invis|hidden|concentrat|flying|fly)/.test(value)) return "info";
    if (/(bless|haste|inspir|protect|advantage)/.test(value)) return "positive";
    return "neutral";
}

function installDismissHandlers(documentRef: Document): void {
    documentRef.addEventListener("pointerdown", event => {
        const target = event.target;
        const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
        if (element?.closest(".bi-card-context-wrap")) return;
        closeAllCardMenus(documentRef);
    });
    documentRef.addEventListener("keydown", event => {
        if (event.key === "Escape") closeAllCardMenus(documentRef);
    });
}

function closeAllCardMenus(documentRef: Document): void {
    for (const wrapper of documentRef.querySelectorAll<HTMLElement>(".bi-card-context-wrap")) {
        const trigger = wrapper.querySelector<HTMLButtonElement>(":scope > .bi-card-context-trigger");
        const menu = wrapper.querySelector<HTMLElement>(":scope > .bi-card-context-menu");
        if (menu) menu.hidden = true;
        trigger?.setAttribute("aria-expanded", "false");
    }
}

function installStyles(documentRef: Document): void {
    if (documentRef.head.querySelector("style[data-role='encounter-card-affordances-ui-style']")) return;
    const style = documentRef.createElement("style");
    style.dataset.role = "encounter-card-affordances-ui-style";
    style.textContent = `
.block-initiative-app .bi-participation-action{display:block;margin-bottom:.55rem}
.block-initiative-app .bi-participation-marker{display:inline-block;margin-inline-start:.4rem;font-size:.72rem;font-weight:700;color:inherit;border:1px solid currentColor;border-radius:.3rem;padding:.06rem .3rem}
.block-initiative-app .bi-out-of-combat{border-style:dashed}

.block-initiative-app .bi-card-initiative{display:grid;justify-items:end;align-content:start;min-width:3.2rem;margin-left:auto;font-variant-numeric:tabular-nums}
.block-initiative-app .bi-card-initiative-total{font-size:1.45rem;line-height:1;font-weight:800}
.block-initiative-app .bi-acted-toggle{margin-left:.3rem}
.block-initiative-app .bi-card-context-wrap{position:relative;flex:0 0 auto;align-self:flex-start}
.block-initiative-app .bi-card-context-trigger{border:0;background:transparent;color:inherit;font-size:1.35rem;line-height:1;padding:.05rem .25rem;border-radius:.3rem;opacity:.68}
.block-initiative-app .bi-card-context-trigger:hover,.block-initiative-app .bi-card-context-trigger:focus-visible{opacity:1;background:var(--bi-soft)}
.block-initiative-app .bi-card-context-menu{position:absolute;z-index:70;top:calc(100% + .3rem);right:0;width:min(25rem,calc(100vw - 2rem));padding:.7rem;border:1px solid var(--bi-border);border-radius:.55rem;background:var(--bs-body-bg,#fff);box-shadow:0 .55rem 1.4rem rgba(0,0,0,.28)}
.block-initiative-app .bi-card-context-menu[hidden]{display:none!important}
.block-initiative-app .bi-card-context-heading{display:block;margin-bottom:.45rem}
.block-initiative-app .bi-card-context-conditions{display:block!important;width:auto!important;flex:none!important;border:0!important;padding:0!important;margin:0!important}
.block-initiative-app .bi-card-context-conditions .bi-condition-editor{display:flex;min-width:0}
.block-initiative-app .bi-card-condition-summary{flex:1 0 100%;width:100%;display:flex;flex-wrap:wrap;gap:.3rem;align-items:center}
.block-initiative-app .bi-card-condition-chip,.block-initiative-app .bi-card-context-menu .bi-condition-chip{border:1px solid transparent;border-radius:999px;padding:.14rem .5rem;font-size:.76rem;font-weight:650;line-height:1.25}
.block-initiative-app .bi-card-context-menu .bi-condition-chip{cursor:pointer}
.block-initiative-app [data-condition-tone='danger']{background:rgba(220,53,69,.16);border-color:rgba(220,53,69,.58);color:#ff8794}
.block-initiative-app [data-condition-tone='warning']{background:rgba(255,193,7,.13);border-color:rgba(255,193,7,.55);color:#ffd761}
.block-initiative-app [data-condition-tone='info']{background:rgba(13,202,240,.13);border-color:rgba(13,202,240,.5);color:#74def3}
.block-initiative-app [data-condition-tone='positive']{background:rgba(25,135,84,.16);border-color:rgba(25,135,84,.58);color:#72d69f}
.block-initiative-app [data-condition-tone='neutral']{background:var(--bi-soft);border-color:var(--bi-border);color:inherit}
.block-initiative-app.bi-stats-hidden .bi-card-context-wrap{display:none}
@media(max-width:620px){
  .block-initiative-app .bi-card-initiative{margin-left:0}
  .block-initiative-app .bi-card-context-menu{right:-.25rem}
}
`;
    documentRef.head.append(style);
}

function formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
}


function cssEscape(value: string): string {
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
    return value.replace(/[\\'"\]\[]/g, match => `\\${match}`);
}
