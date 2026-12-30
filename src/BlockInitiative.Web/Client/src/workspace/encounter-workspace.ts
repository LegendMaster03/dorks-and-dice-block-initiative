import { renderEncounterContext } from "./encounter-context-ui.js";
import { renderEncounterNotebook } from "../combat/encounter-notebook-ui.js";
import { updateInspectorNavigation } from "./inspector-navigation.js";
import { renderCombatFollowUps } from "../combat/combat-follow-up-ui.js";
import { pruneFollowUps } from "../combat/combat-follow-ups.js";
import { conditionsFor } from "../conditions/condition-model.js";
import { renderConditionReference } from "../conditions/condition-editor.js";
/**
 * Presentation for the encounter workspace. Server responses still own the
 * order, current block, and round. The inspector presents the selected card's
 * real feature-owned controls, not a second combat tracker or cloned forms.
 */
import type { InitiativePreviewRequest, InitiativePreviewResponse, InitiativeTurnStateResponse } from "../api";
import { friendlyAlliance } from "../application/presentation";
import { getEncounterCardSlot, setEncounterCardDetailHost } from "../encounter-card-renderer";
import { registerAfterRender, requestEnhancement } from "../render-lifecycle";
import { getInitiativeMode } from "../initiative/initiative-mode";
import { installWorkspaceStyles } from "./workspace-styles";

type Preview = { request: InitiativePreviewRequest; response: InitiativePreviewResponse };
type State = { response: InitiativeTurnStateResponse; publicationSource?: string };

export function initializeEncounterWorkspace(): void {
    const rootElement = document.getElementById("tool-root");
    if (!(rootElement instanceof HTMLElement) || rootElement.dataset.workspaceInitialized === "true") return;
    const root: HTMLElement = rootElement;
    root.dataset.workspaceInitialized = "true";
    root.classList.add("bi-workspace");
    installWorkspaceStyles(root.ownerDocument);

    let preview: Preview | null = null;
    let state: State | null = null;
    let selectedId: string | null = null;
    let previousSelection: HTMLElement | null = null;
    let expanded = false;
    let observedTitle: HTMLElement | null=null;
    let toolbarObserver: ResizeObserver | null=null;
    let revealActiveTurn=false;
    let activeRevealToken=0;

    const update = (): void => {
        const setup = root.querySelector<HTMLElement>("[data-role='setup']");
        if (setup) {
            renderEncounterContext(setup);
            renderEncounterNotebook(setup, false, true);
            const order = setup.querySelector<HTMLElement>("[data-role='setup-order-preview']");
            if (order) {
                const visible = Array.from(setup.children).filter(child => child !== order && child.getAttribute("data-role") !== "encounter-context"
                    && child instanceof HTMLElement && !child.hidden).length;
                order.style.setProperty("--bi-setup-rows", String(Math.max(visible, 1)));
            }
        }
        const runner = root.querySelector<HTMLElement>("[data-role='results'] > section:has([data-runner-blocks])");
        if (!runner || !state?.response || !preview?.response) {
            toolbarObserver?.disconnect();observedTitle=null;
            if (previousSelection) setEncounterCardDetailHost(previousSelection, null);
            previousSelection = null;
            root.classList.remove("bi-running-workspace");
            return;
        }
        root.classList.add("bi-running-workspace");
        runner.classList.add("bi-encounter-workspace");
        const current = state.response;
        const standard = getInitiativeMode() === "standard";
        runner.classList.toggle("bi-standard-workspace", standard);
        const byId = new Map(preview.response.orderedCombatants.map(combatant => [combatant.id, combatant]));
        const activeIndex = current.blocks.findIndex(block => block.id === current.activeBlockId);
        const active = current.blocks[activeIndex];
        const noun = standard ? "turn" : "block";
        const top = runner.querySelector<HTMLElement>(":scope > .bi-row");
        const title = top?.querySelector<HTMLElement>(":scope > div:first-child");
        if (title) {
            title.classList.add("bi-workspace-title");
            const round = title.querySelector<HTMLElement>(":scope > strong");
            if (round) round.textContent = `Round ${current.round} · ${standard ? "Standard Initiative" : "Block Initiative"}`;
            const heading = title.querySelector<HTMLElement>("h3");
            if (heading && active) {
                heading.textContent = standard
                    ? `Turn ${activeIndex + 1} · ${byId.get(active.memberOrder[0])?.name ?? "Combatant"}`
                    : `Block ${activeIndex + 1} · ${friendlyAlliance(active.groupId)}`;
            }
            let hint = title.querySelector<HTMLElement>("[data-role='workspace-turn-summary']");
            if (!hint) {
                hint = document.createElement("div");
                hint.className = "bi-muted bi-workspace-turn-summary";
                hint.dataset.role = "workspace-turn-summary";
                title.append(hint);
            }
            const activeRows = runner.querySelectorAll<HTMLElement>("[data-runner-block].bi-active .bi-runner-member[data-combatant-id]");
            const participating = Array.from(activeRows).filter(row => !row.classList.contains("bi-out-of-combat"));
            const acted = participating.filter(row => row.querySelector<HTMLInputElement>("[data-role='acted-toggle']")?.checked).length;
            hint.textContent = active
                ? standard
                    ? `One combatant acts now · Turn ${activeIndex + 1} of ${current.blocks.length}`
                    : `${acted} of ${participating.length} marked acted · ${active.groupId === "players" && participating.length > 1
                        ? "Players may act in any order" : participating.length > 1 ? "These combatants share a turn" : "One combatant in this block"}`
                : "No active combatant.";
        }

        const navigation = runner.querySelector<HTMLElement>(":scope > .bi-sequence");
        if (navigation) {
            navigation.setAttribute("role", "navigation");
            navigation.setAttribute("aria-label", "Turn order");
            if (!navigation.querySelector(":scope > .bi-workspace-nav-heading")) {
                const heading = document.createElement("strong");
                heading.className = "bi-workspace-nav-heading";
                heading.textContent = "Turn order";
                navigation.prepend(heading);
            }
            const buttons = Array.from(navigation.querySelectorAll<HTMLButtonElement>(".bi-block-jump"));
            buttons.forEach((button, index) => {
                const block = current.blocks[index];
                if (!block) return;
                button.dataset.workspaceSide = sideTone(block.groupId);
                button.dataset.workspaceState = index === activeIndex ? "active" : index < activeIndex ? "completed" : "upcoming";
                const title = standard ? byId.get(block.memberOrder[0])?.name ?? "Combatant" : friendlyAlliance(block.groupId);
                const label = `${index + 1}. ${title}`;
                const stateLabel = index === activeIndex ? "Active" : index < activeIndex ? "Passed" : "Upcoming";
                const detail = standard ? friendlyAlliance(block.groupId) : `${block.memberOrder.length} member${block.memberOrder.length === 1 ? "" : "s"}`;
                // The original button and its scroll handler remain intact.
                if (button.dataset.workspaceLabel !== `${label}|${stateLabel}|${detail}` || !button.querySelector("strong")) {
                    const name = document.createElement("strong");
                    name.textContent = label;
                    const note = document.createElement("small");
                    note.textContent = `${stateLabel} · ${detail}`;
                    button.replaceChildren(name, note);
                    button.dataset.workspaceLabel = `${label}|${stateLabel}|${detail}`;
                }
                button.setAttribute("aria-label", `Jump to ${noun} ${index + 1}: ${title}, ${stateLabel}`);
                if (index === activeIndex) button.setAttribute("aria-current", "step");
                else button.removeAttribute("aria-current");
            });
        }

        const blocks = Array.from(runner.querySelectorAll<HTMLElement>("[data-runner-block]"));
        for (const [index, panel] of blocks.entries()) {
            const block = current.blocks[index];
            if (!block) continue;
            panel.dataset.workspaceSide = sideTone(block.groupId);
            const header = panel.querySelector<HTMLElement>(".bi-runner-block-head");
            const blockHeading = header?.querySelector<HTMLElement>("h4");
            if (blockHeading && !standard) blockHeading.textContent = friendlyAlliance(block.groupId);
            const badges = header?.querySelector<HTMLElement>(".bi-badges");
            if (badges) {
                for (const badge of badges.querySelectorAll<HTMLElement>(".bi-badge:not(.bi-kaiju)")) badge.hidden = true;
                badges.hidden = !badges.querySelector(".bi-kaiju");
            }
            let status = header?.querySelector<HTMLElement>(".bi-workspace-block-status");
            if (header && !status) {
                status = document.createElement("span");
                status.className = "bi-workspace-block-status";
                header.append(status);
            }
            if (status) {
                status.textContent = index === activeIndex ? "Active" : index < activeIndex ? "Passed" : "Upcoming";
                status.dataset.workspaceState = index === activeIndex ? "active" : index < activeIndex ? "completed" : "upcoming";
            }
            const cards = Array.from(panel.querySelectorAll<HTMLElement>(".bi-runner-member[data-combatant-id]"));
            for (const card of cards) {
                card.dataset.workspaceSide = sideTone(block.groupId);
                ensureInspectorButton(card);
                updateHealthBar(card);
            }
        }

        const stack = runner.querySelector<HTMLElement>("[data-runner-blocks]");
        if (!stack) return;
        // The central stack remains the original drag-and-drop destination.
        ensureColumnHead(stack);
        const cards = Array.from(stack.querySelectorAll<HTMLElement>(".bi-runner-member[data-combatant-id]"));
        if (!cards.some(card => card.dataset.combatantId === selectedId)) selectedId = active?.memberOrder[0] ?? cards[0]?.dataset.combatantId ?? null;
        const selected = cards.find(card => card.dataset.combatantId === selectedId) ?? null;
        const inspector = ensureInspector(runner);
        const host = inspector.querySelector<HTMLElement>("[data-role='inspector-details']")!;
        const expand = inspector.querySelector<HTMLButtonElement>("[data-action='expand-inspector']")!;
        runner.classList.toggle("bi-inspector-expanded", expanded);
        expand.textContent = expanded ? "Dock" : "Expand";
        expand.setAttribute("aria-pressed", String(expanded));
        expand.onclick = () => {
            expanded = !expanded;
            update();
            if (expanded) inspector.scrollIntoView({ block: "nearest", behavior: "smooth" });
        };
        if (previousSelection && previousSelection !== selected) setEncounterCardDetailHost(previousSelection, null);
        if (inspector.dataset.inspectedId !== selectedId) {
            inspector.scrollTop = 0;
            inspector.dataset.inspectedId = selectedId ?? "";
        }
        previousSelection = selected;
        if (selected) setEncounterCardDetailHost(selected, host);
        for (const card of cards) {
            const focused = card === selected;
            card.classList.toggle("bi-inspected", focused);
            const inspect=card.querySelector<HTMLButtonElement>("[data-action='inspect-combatant']");
            if(inspect){inspect.setAttribute("aria-pressed",String(focused));inspect.textContent=focused?"Selected":"Details";}
        }
        const selectedName=selectedId?byId.get(selectedId)?.name??null:null;
        const inspectorTitle=inspector.querySelector<HTMLElement>(".bi-inspector-header h3");
        if(inspectorTitle)inspectorTitle.textContent=selectedName??"Combatant details";
        renderInspectorSummary(inspector, selected, selectedName);
        updateInspectorNavigation(inspector);
        inspector.hidden = !selected;
        const hiddenStats = root.classList.contains("bi-stats-hidden");
        if(title){
            renderCombatFollowUps(title,preview.response.orderedCombatants.map(actor=>({
                id:actor.id,name:actor.name,order:current.blocks.findIndex(block=>block.memberOrder.includes(actor.id))
            })),current.round,activeIndex,selectedId,hiddenStats);
            renderEncounterNotebook(title, hiddenStats);
            // The follow-up queue can change the sticky turn header height.
            // Keep the docked inspector and turn list below it, not underneath.
            const measure=()=>{
                const advance=runner.querySelector<HTMLElement>(":scope > .bi-actions.bi-primary");
                const height=Math.ceil(Math.max(title.getBoundingClientRect().height,advance?.getBoundingClientRect().height??0))+8;
                runner.style.setProperty("--bi-turn-toolbar-height",height+"px");
            };
            if(observedTitle!==title){
                toolbarObserver?.disconnect();observedTitle=title;
                if(typeof ResizeObserver!=="undefined"){
                    toolbarObserver=new ResizeObserver(measure);toolbarObserver.observe(title);
                }
            }
            measure();
        }
        // A long roster can leave the page scrolled to its bottom from
        // preparation or a previous turn. Reveal the active row when the
        // DM starts/resumes/advances, but never move the page during other
        // edits or when merely inspecting a different creature.
        if(revealActiveTurn){
            revealActiveTurn=false;
            const token=++activeRevealToken;
            // Wait until the whole runner and ResizeObserver have settled.
            // Cancel a prior smooth setup/preview scroll explicitly so it
            // can not carry the newly active row underneath the sticky bar.
            window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>{
                if(token!==activeRevealToken||!runner.isConnected||!window.matchMedia("(min-width: 851px)").matches)return;
                const activePanel=runner.querySelector<HTMLElement>("[data-runner-block].bi-active");
                if(!activePanel)return;
                const rect=activePanel.getBoundingClientRect();
                const headings=stack.querySelector<HTMLElement>(".bi-workspace-column-head");
                const stickyTop=title?parseFloat(getComputedStyle(title).top)||0:0;
                const safeTop=stickyTop+(title?.getBoundingClientRect().height??0)+(headings?.getBoundingClientRect().height??0)+16;
                if(rect.top<safeTop||rect.top>window.innerHeight-48)
                    window.scrollTo({top:Math.max(0,window.scrollY+rect.top-safeTop),behavior:"instant"});
                else window.scrollTo({top:window.scrollY,behavior:"instant"});
            }));
        }
        // Hide stats is the existing player-facing view, not just a compact
        // layout. Do not expose the selected combatant's DM-only controls.
        for (const button of runner.querySelectorAll<HTMLButtonElement>(".bi-card-condition-summary button")) {
            button.disabled = hiddenStats;
        }
        const info = runner.querySelector<HTMLElement>(":scope > [data-role='reorder-hint']");
        if (info) info.textContent = standard
            ? "Drag a combatant’s grip to change the turn order, or use the arrow keys."
            : "Drag a combatant’s grip to move it across blocks. Blocks are rebuilt from the new order; initiative rolls do not change.";
    };

    function ensureInspectorButton(card: HTMLElement): void {
        const identity = getEncounterCardSlot(card, "identity");
        if (!identity) return;
        // Rules Wiki links continue to open the statblock. This explicit
        // selector is independent of links, health and drag controls.
        let button = identity.querySelector<HTMLButtonElement>("[data-action='inspect-combatant']");
        if (!button) {
            button = document.createElement("button");
            button.type = "button";
            button.className = "bi-inspect-combatant";
            button.dataset.action = "inspect-combatant";
            button.textContent = "Details";
            identity.append(button);
        }
        const name = identity.querySelector("strong")?.textContent ?? "combatant";
        button.setAttribute("aria-label", `Inspect ${name}`);
        const select = () => {
            selectedId = card.dataset.combatantId ?? null;
            update();
            if (expanded || window.matchMedia("(max-width: 850px)").matches) {
                root.querySelector("[data-role='combatant-inspector']")?.scrollIntoView({ block: "start", behavior: "smooth" });
            }
        };
        button.onclick = select;
        // Preserve statblock anchor navigation; clicking an ordinary name is
        // also a fast inspection shortcut. Details is the keyboard action.
        identity.onclick = event => {
            const target = event.target instanceof Element ? event.target : null;
            if (!target?.closest("a, button, input, select") && !root.classList.contains("bi-stats-hidden")) select();
        };
    }

    window.addEventListener("block-initiative:preview", event => {
        preview = (event as CustomEvent<Preview>).detail;
        if(preview)pruneFollowUps(new Set(preview.response.orderedCombatants.map(actor=>actor.id)));
    });
    window.addEventListener("block-initiative:state", event => {
        const next = (event as CustomEvent<State>).detail;
        if (!next?.response) return;
        if (["start","resume","advance","previous"].includes(next.publicationSource??""))revealActiveTurn=true;
        if (next.publicationSource === "start" || next.publicationSource === "resume") {
            selectedId = null;
        } else if (next.publicationSource === "advance" || next.publicationSource === "previous") {
            const prior = state?.response.blocks.find(block => block.id === state?.response.activeBlockId);
            if (!selectedId || prior?.memberOrder.includes(selectedId)) {
                selectedId = null;
            }
        }
        state = next;
    });
    // Applying an effect from a roster row should immediately expose that
    // actor's linked condition or spell in the inspector, without another
    // click that can race the condition editor's structural refresh.
    root.addEventListener("block-initiative:conditions-changed",event=>{
        const detail=(event as CustomEvent<{combatantId?:string;structural?:boolean}>).detail;
        if(detail?.structural&&detail.combatantId&&root.querySelector(".bi-encounter-workspace")){
            selectedId=detail.combatantId;
            requestEnhancement();
        }
    });
    // HP editors may update their own controls without a full enhancement.
    window.addEventListener("block-initiative:combat-state-change", () => requestEnhancement());
    registerAfterRender("encounter-workspace", 215, update);
}

function sideTone(groupId: string): string {
    return groupId === "players" ? "party" : groupId === "enemies" ? "adversaries" : "other";
}

function ensureColumnHead(stack: HTMLElement): void {
    if (stack.querySelector(":scope > .bi-workspace-column-head")) return;
    const column = document.createElement("div");
    column.className = "bi-workspace-column-head";
    for (const [index, text] of ["", "Init.", "Combatant", "Std. AC", "HP / Pool", "Conditions", "Acted", ""].entries()) {
        const span = document.createElement("span");
        span.textContent = text;
        span.dataset.column = String(index);
        column.append(span);
    }
    stack.prepend(column);
}

function ensureInspector(runner: HTMLElement): HTMLElement {
    let inspector = runner.querySelector<HTMLElement>(":scope > [data-role='combatant-inspector']");
    if (inspector) return inspector;
    inspector = document.createElement("aside");
    inspector.dataset.role = "combatant-inspector";
    inspector.className = "bi-combatant-inspector";
    inspector.setAttribute("aria-label", "Combatant details");
    const header = document.createElement("div");
    header.className = "bi-inspector-header";
    const title = document.createElement("h3");
    title.textContent = "Combatant details";
    const expand = document.createElement("button");
    expand.type = "button";
    expand.className = "btn btn-sm btn-outline-secondary";
    expand.dataset.action = "expand-inspector";
    expand.title = "Expand the selected combatant's details";
    header.append(title, expand);
    const summary = document.createElement("div");
    summary.dataset.role = "inspector-summary";
    const host = document.createElement("div");
    host.dataset.role = "inspector-details";
    host.className = "bi-inspector-details";
    const toolbar=document.createElement("div");toolbar.className="bi-inspector-toolbar";
    const nav=document.createElement("nav");nav.dataset.role="inspector-navigation";nav.setAttribute("aria-label","Combatant reference sections");nav.hidden=true;
    toolbar.append(header,nav);
    inspector.append(toolbar, summary, host);
    runner.append(inspector);
    return inspector;
}

function updateHealthBar(card: HTMLElement): void {
    const summary = card.querySelector<HTMLElement>(".bi-card-secondary-health [data-role='hp-summary']");
    const health = summary?.closest<HTMLElement>(".bi-card-secondary-health");
    if (!health) return;
    const match = /^(-?\d+)\s*\/\s*(\d+)$/.exec(summary?.dataset.baseHp ?? summary?.textContent?.trim() ?? "");
    health.classList.toggle("bi-has-health-bar", Boolean(match && Number(match[2]) > 0));
    if (match && Number(match[2]) > 0) {
        const fraction = Math.max(0, Math.min(1, Number(match[1]) / Number(match[2])));
        health.style.setProperty("--bi-hp-fraction", `${fraction * 100}%`);
        health.classList.toggle("bi-low-health", fraction < .35);
    }
}

function renderInspectorSummary(inspector: HTMLElement, card: HTMLElement | null, name: string | null): void {
    const summary = inspector.querySelector<HTMLElement>("[data-role='inspector-summary']")!;
    if (!card) {
        summary.replaceChildren();
        delete summary.dataset.signature;
        delete summary.dataset.combatantId;
        return;
    }
    const metric = getEncounterCardSlot(card, "metrics");
    const health = metric?.querySelector<HTMLButtonElement>("[data-role='hp-summary']");
    const speed = metric?.querySelector(".bi-card-secondary-left")?.textContent?.trim();
    const profiles = [
        ["ac", "Standard"], ["touch-ac", "Touch"], ["flat-footed-ac", "Flat-Footed"], ["exposed-touch-ac", "Exposed Touch"]
    ].map(([key, label]) => ({ label, value: metric?.querySelector(`[data-stat='${key}'] strong`)?.textContent?.trim() }));
    const conditions = Array.from(getEncounterCardSlot(card, "condition-summary")?.querySelectorAll<HTMLElement>(".bi-card-condition-chip") ?? []).map(chip => chip.textContent).join(", ");
    const sameCombatant = summary.dataset.combatantId === card.dataset.combatantId;
    const signature = JSON.stringify({ name, hp: health?.textContent, chaos: card.dataset.chaosSummary, speed, profiles, side: card.dataset.workspaceSide });
    let metrics = summary.querySelector<HTMLElement>(".bi-inspector-metrics");
    let conditionSlot = summary.querySelector<HTMLElement>("[data-role='inspector-conditions']");
    if (!sameCombatant || !metrics || !conditionSlot) {
        metrics = document.createElement("div");
        metrics.className = "bi-inspector-metrics";
        conditionSlot = document.createElement("div");
        conditionSlot.dataset.role = "inspector-conditions";
        summary.replaceChildren(metrics, conditionSlot);
    }
    summary.dataset.combatantId = card.dataset.combatantId;
    // Update metrics independently so HP changes never discard an open condition
    // reference or interrupt a click while its authored explanation is loading.
    if (!sameCombatant || summary.dataset.signature !== signature) {
        summary.dataset.signature = signature;
        const content: HTMLElement[] = [];
        if (health) {
            const row = document.createElement("div");
            row.className = "bi-inspector-health";
            const value = document.createElement("strong");
            value.textContent = health.textContent ?? "";
            const caption = document.createElement("span");
            caption.textContent = "Hit points";
            const button = document.createElement("button");
            button.type = "button";
            button.className = "btn btn-sm btn-outline-secondary";
            button.textContent = "Adjust HP";
            button.onclick = () => {
                const editor = card.querySelector<HTMLButtonElement>("[data-role='hp-summary']");
                editor?.scrollIntoView({ block: "nearest" });
                editor?.click();
            };
            row.append(caption, value, button);
            content.push(row);
        }
        if (card.dataset.chaosSummary) {
            const row = document.createElement("div");
            row.className = "bi-inspector-health";
            const caption = document.createElement("span");
            caption.textContent = "Chaos / areas";
            const value = document.createElement("strong");
            value.textContent = card.dataset.chaosSummary;
            row.append(caption, value);
            content.push(row);
        }
        if (profiles.some(profile => profile.value)) {
            const label = document.createElement("strong");
            label.className = "bi-inspector-section-label";
            label.textContent = "Armor Class";
            const grid = document.createElement("div");
            grid.className = "bi-inspector-ac";
            for (const { label, value } of profiles) {
                // Unknown attack profiles are not inferred. A single source AC is
                // still usable in standard 5e encounters.
                if (!value) continue;
                const tile = document.createElement("div");
                const number = document.createElement("strong");
                number.textContent = value;
                const caption = document.createElement("small");
                caption.textContent = label;
                tile.append(number, caption);
                grid.append(tile);
            }
            content.push(label, grid);
        }
        if (speed) {
            const p = document.createElement("div");
            p.className = "bi-muted";
            p.textContent = speed;
            content.push(p);
        }
        metrics.replaceChildren(...content);
        metrics.hidden = !content.length;
    }
    const tracked=conditionsFor(card.dataset.combatantId??"");
    const conditionSignature=JSON.stringify(tracked);
    if (conditionSlot.dataset.signature === conditionSignature) return;
    conditionSlot.dataset.signature=conditionSignature;
    const conditionRow = document.createElement("div");
    conditionRow.className = "bi-inspector-condition";
    const info = document.createElement("span");
    info.textContent = conditions || "No tracked conditions";
    const controls = document.createElement("button");
    controls.type = "button";
    controls.className = "btn btn-sm btn-outline-secondary";
    controls.textContent = "+ Condition";
    controls.title = "Track a condition";
    controls.onclick = () => {
        const trigger = card.querySelector<HTMLButtonElement>(".bi-quick-condition-add");
        trigger?.scrollIntoView({ block: "nearest" });
        trigger?.click();
    };
    if(tracked.length){
        const references=document.createElement("div");references.className="bi-inspector-condition-references";
        // Preserve unaffected disclosures and their loaded reference text when
        // another condition is added/edited on the same selected combatant.
        const existing = new Map(Array.from(conditionSlot.querySelectorAll<HTMLElement>(".bi-condition-reference"))
            .map(reference => [reference.dataset.signature, reference]));
        for(const condition of tracked){
            const key = JSON.stringify(condition);
            const reference = existing.get(key) ?? renderConditionReference(condition);
            reference.dataset.signature = key;
            references.append(reference);
        }
        conditionRow.append(references,controls);
    }else conditionRow.append(info, controls);
    conditionSlot.replaceChildren(conditionRow);
}
