/**
 * Composes the Block Initiative application from roster, preview, encounter
 * runner, and Tool Host adapters. Rules and feature-specific UI state belong
 * to their modules; this entry point coordinates readiness and lifecycle.
 */

import {
    publishInitiativePreview,
    requestInitiativePreview
} from "./api";
import { mountApplicationShell } from "./application/app-shell";
import { EncounterRunnerController } from "./application/encounter-runner";
import { renderInitiativePreview } from "./application/initiative-preview";
import type { InitiativePreviewRequest } from "./api";
import {
    initiativePreviewUrl,
    initiativeStateUrl,
    loadToolHostContext
} from "./host";
import type { ToolHostContext } from "./host";
import { RosterController } from "./roster/roster-controller";
import { consumeHexCrawlHandoffUrl, parseHexCrawlHandoff } from "./integrations/hex-crawl-handoff";
import type { HexCrawlEncounterHandoff } from "./integrations/hex-crawl-handoff";
import { SetupOrderPreview } from "./workspace/setup-order-preview";
import { readAutomaticEncounter } from "./persistence/encounter-storage";

const root = document.getElementById("tool-root");
if (!(root instanceof HTMLElement)) {
    throw new Error(
        "Block Initiative could not find the Dorks & Dice tool root.");
}

const appRoot: HTMLElement = root;
const shell = mountApplicationShell(appRoot);

const setup = query<HTMLElement>("[data-role='setup']");
const hostStatus =
    query<HTMLElement>("[data-role='host-status']");
const message =
    query<HTMLElement>("[data-role='message']");
const results =
    query<HTMLElement>("[data-role='results']");
const previewButton =
    query<HTMLButtonElement>("[data-action='preview']");

let previewUrl: string | null = null;
let stateUrl: string | null = null;
let busy = false;
let connectingHost = false;
let rosterRevision = 0;
let previewRequestSequence = 0;

let roster!: RosterController;
const setupPreview = new SetupOrderPreview(query<HTMLElement>("[data-role='setup-order-preview']"));

const runner = new EncounterRunnerController({
    results,
    setup,
    previewButton,
    getStateUrl: () => stateUrl,
    groupName: groupId =>
        roster.groupName(groupId),
    showError,
    onEditingChanged: handleRosterChanged
});

roster = new RosterController({
    shell,
    onChanged: handleRosterChanged,
    showError
});
roster.initialize();
consumeHexCrawlHandoff();

previewButton.onclick =
    () => void buildPreview();

updateReady();

const contextUrl = root.dataset.toolContextUrl;
if (!contextUrl) {
    previewUrl = initiativePreviewUrl(null);
    stateUrl = initiativeStateUrl(null);
    hostStatus.textContent =
        "Standalone development mode. "
        + "Rules Core autocomplete is available only when hosted "
        + "by Dorks & Dice.";
    updateReady();
} else {
    roster.setRulesCoreSearchEnabled(true);
    void connectHostedContext();
}

async function connectHostedContext(): Promise<void> {
    if (!contextUrl || connectingHost) return;

    connectingHost = true;
    previewUrl = null;
    stateUrl = null;
    hostStatus.textContent =
        "Connecting to Dorks & Dice…";
    updateReady();

    try {
        const context: ToolHostContext =
            await loadToolHostContext(contextUrl);
        previewUrl = initiativePreviewUrl(context);
        stateUrl = initiativeStateUrl(context);
        hostStatus.textContent = context.user
            ? `Signed in as ${context.user.displayName || context.user.id}. Rules Core monster search uses your source access.`
            : "Manual encounters do not require sign-in. "
                + "Rules Core search shows content available "
                + "to anonymous access.";
        clearMessage();
    } catch (error) {
        showError(error);
        renderHostRetry();
    } finally {
        connectingHost = false;
        updateReady();
    }
}

function renderHostRetry(): void {
    hostStatus.replaceChildren();

    const text = document.createElement("span");
    text.textContent =
        "Dorks & Dice connection is unavailable. ";

    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "btn btn-sm btn-outline-secondary";
    retry.textContent = "Retry connection";
    retry.onclick = () => void connectHostedContext();

    hostStatus.append(text, retry);
}

function handleRosterChanged(): void {
    rosterRevision += 1;
    results.replaceChildren();
    setup.hidden = false;
    clearMessage();

    previewButton.textContent =
        runner.isEditing
            ? "Review encounter changes"
            : "Build initiative blocks";

    updateReady();
}

function consumeHexCrawlHandoff(): void {
    const hasHandoffId = new URLSearchParams(window.location.search).has("hexEncounterId");
    let handoff: HexCrawlEncounterHandoff | null = null;
    try {
        handoff = parseHexCrawlHandoff(window.location.search);
    } catch (error) {
        showError(error);
    } finally {
        if (hasHandoffId) {
            const cleanPath = consumeHexCrawlHandoffUrl(new URL(window.location.href));
            window.history.replaceState(window.history.state, "", cleanPath);
        }
    }
    if (!handoff) return;

    const existing = readAutomaticEncounter();
    renderHexCrawlHandoff(handoff, Boolean(existing));
    if (!existing && handoff.combatants.length > 0) {
        roster.importHandoffCombatants(handoff.combatants);
    }
}

function renderHexCrawlHandoff(
    handoff: HexCrawlEncounterHandoff,
    savedEncounterExists: boolean
): void {
    const host = query<HTMLElement>("[data-role='hex-crawl-handoff']");
    host.replaceChildren();

    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = `Hex Crawl encounter · ${handoff.encounter.outcome}`;

    const context = document.createElement("div");
    context.className = "bi-muted";
    const watch = handoff.timeContext.watchNumber !== null
        ? ` · watch ${handoff.timeContext.watchNumber}`
        : "";
    const hex = handoff.worldContext.hex
        ? ` · hex ${handoff.worldContext.hex.q},${handoff.worldContext.hex.r}`
        : "";
    context.textContent =
        `${handoff.identity.expeditionName} · day ${handoff.timeContext.day}${watch}${hex} · ${handoff.timeContext.expeditionElapsedHours} h elapsed`;

    const summary = document.createElement("div");
    summary.textContent = handoff.worldContext.location
        ? `${handoff.worldContext.location.name}: ${handoff.encounter.summary}`
        : handoff.encounter.summary;
    copy.append(title, context, summary);

    if (handoff.encounter.dmNote) {
        const note = document.createElement("div");
        note.className = "bi-muted";
        note.textContent = `DM note: ${handoff.encounter.dmNote}`;
        copy.append(note);
    }

    const structuredCount = handoff.circumstances.length
        + handoff.effects.length
        + handoff.resources.length
        + handoff.linkedScenes.length;
    if (structuredCount > 0 || handoff.journeyProvenance) {
        const structured = document.createElement("div");
        structured.className = "bi-muted";
        const parts = [
            `${handoff.circumstances.length} circumstance(s)`,
            `${handoff.effects.length} effect(s)`,
            `${handoff.resources.length} resource(s)`,
            `${handoff.linkedScenes.length} linked scene(s)`
        ];
        if (handoff.journeyProvenance) {
            parts.push(`journey event ${handoff.journeyProvenance.eventKey}`);
        }
        structured.textContent = `Structured Hex Crawl context: ${parts.join(" · ")}.`;
        copy.append(structured);
    }

    const rosterStatus = document.createElement("div");
    rosterStatus.className = "bi-muted";
    rosterStatus.textContent = savedEncounterExists && handoff.combatants.length > 0
        ? "A saved Block Initiative encounter is being restored, so the imported combatant roster was not applied automatically."
        : handoff.combatants.length > 0
            ? `Imported ${handoff.combatants.reduce((sum, combatant) => sum + combatant.quantity, 0)} combatant(s). Enter or roll initiative to continue.`
            : "Hex Crawl did not include a structured combatant roster for this encounter. Add the combatants here, then build initiative blocks.";
    copy.append(rosterStatus);

    host.append(copy);
    if (handoff.returnContext.returnPath) {
        const back = document.createElement("a");
        back.className = "btn btn-sm btn-outline-secondary";
        back.href = handoff.returnContext.returnPath;
        back.textContent = "Return to Hex Crawl";
        host.append(back);
    }
    host.hidden = false;
}

function updateReady(): void {
    const connected =
        Boolean(previewUrl);

    roster.updateReady({
        connected,
        busy,
        editing: runner.isEditing
    });

    appRoot.dataset.initiativeServiceConnected =
        String(connected);
    appRoot.dataset.initiativeRosterReady =
        String(!previewButton.disabled);

    // The summary is informational only; the existing reviewed Start/Resume
    // path below still owns state and tie adjudication.
    if (!setup.hidden && previewUrl && !busy && !previewButton.disabled) {
        try {
            setupPreview.refresh(previewUrl, {
                combatants: roster.collect(),
                manualOrderOverride: null,
                tacticalGroupMode: roster.currentGroupMode()
            });
        } catch {
            setupPreview.refresh(null, null);
        }
    } else {
        setupPreview.refresh(null, null);
    }


    window.dispatchEvent(
        new CustomEvent(
            "block-initiative:service-readiness",
            {
                detail: {
                    connected,
                    busy,
                    ready:
                        !previewButton.disabled
                }
            }));
}

async function buildPreview(
    manualOrderOverride: string[] | null = null
): Promise<void> {
    if (!previewUrl || busy) return;

    const requestSequence =
        ++previewRequestSequence;
    const requestRosterRevision =
        rosterRevision;

    busy = true;
    updateReady();

    try {
        const request: InitiativePreviewRequest = {
            combatants: roster.collect(),
            manualOrderOverride,
            tacticalGroupMode:
                roster.currentGroupMode()
        };

        const previewResult =
            await requestInitiativePreview(
                previewUrl,
                request);

        if (requestSequence !== previewRequestSequence
            || requestRosterRevision !== rosterRevision) {
            return;
        }

        publishInitiativePreview(previewResult);
        const preview = previewResult.response;
        const effectiveRequest = previewResult.request;

        renderInitiativePreview({
            results,
            preview,
            request: effectiveRequest,
            editingRunningEncounter:
                runner.isEditing,
            groupName:
                groupId => roster.groupName(groupId),
            onApplyManualOrder:
                order => void buildPreview(order),
            onStart:
                () => void runner.start(
                    effectiveRequest,
                    preview),
            onResume:
                () => void runner.resume(
                    effectiveRequest,
                    preview)
        });

        results.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    } catch (error) {
        if (requestSequence === previewRequestSequence
            && requestRosterRevision === rosterRevision) {
            showError(error);
        }
    } finally {
        if (requestSequence === previewRequestSequence) {
            busy = false;
            updateReady();
        }
    }
}

function query<T extends Element>(
    selector: string,
    scope: ParentNode = shell
): T {
    const element =
        scope.querySelector(selector);
    if (!(element instanceof Element)) {
        throw new Error(
            `Missing ${selector}`);
    }
    return element as T;
}

function clearMessage(): void {
    message.hidden = true;
    message.className = "";
    message.textContent = "";
}

function showError(error: unknown): void {
    message.hidden = false;
    message.className = "bi-message bi-error";
    message.textContent =
        error instanceof Error
            ? error.message
            : "Something went wrong.";
}
