/**
 * A non-publishing preview of the same server-derived initiative order used
 * by the Start/Resume action. Its asynchronous response is never a ruling,
 * never starts an encounter, and never replaces saved or running state.
 */
import type { InitiativePreviewRequest, InitiativePreviewResponse } from "../api";
import { requestInitiativePreview } from "../api";
import { friendlyAlliance, formatNumber } from "../application/presentation";
import { getInitiativeMode } from "../initiative/initiative-mode";

export class SetupOrderPreview {
    private timer: number | undefined;
    private version = 0;
    private lastKey: string | null = null;

    public constructor(private readonly panel: HTMLElement) {}

    public refresh(url: string | null, request: InitiativePreviewRequest | null): void {
        const key = url && request
            ? JSON.stringify({ url, request, mode: getInitiativeMode() })
            : null;
        if (key === this.lastKey && key !== null) return;
        this.lastKey = key;
        const version = ++this.version;
        window.clearTimeout(this.timer);
        if (!url || !request) {
            this.showMessage("Enter names and initiative results for at least two combatants.");
            return;
        }
        this.showMessage("Updating turn order…");
        this.timer = window.setTimeout(async () => {
            try {
                const preview = await requestInitiativePreview(url, request, { background: true });
                if (version !== this.version) return;
                this.render(preview.response, preview.request.initiativeMode === "standard");
            } catch {
                if (version !== this.version) return;
                this.lastKey = null;
                this.showMessage("Preview unavailable. Start encounter will retry and show any errors.");
            }
        }, 220);
    }

    private get body(): HTMLElement {
        return this.panel.querySelector<HTMLElement>("[data-role='setup-order-body']")!;
    }

    private showMessage(message: string): void {
        const text = document.createElement("p");
        text.className = "bi-muted";
        text.textContent = message;
        this.body.replaceChildren(text);
    }

    private render(preview: InitiativePreviewResponse, standard: boolean): void {
        const rows: HTMLElement[] = [];
        if (preview.requiresAdjudication) {
            const notice = document.createElement("p");
            notice.className = "bi-message bi-warning";
            notice.textContent = "A tie needs a DM ruling. Select Start encounter to arrange the tied combatants before play.";
            rows.push(notice);
        }
        const byId = new Map(preview.orderedCombatants.map(c => [c.id, c]));
        for (const [index, block] of preview.blocks.entries()) {
            const row = document.createElement("div");
            row.className = "bi-setup-order-row";
            row.dataset.side = block.groupId === "players" ? "party" : block.groupId === "enemies" ? "adversaries" : "other";
            const head = document.createElement("strong");
            head.textContent = `${standard ? "Turn" : "Block"} ${index + 1} · ${friendlyAlliance(block.groupId)}`;
            const names = document.createElement("span");
            names.textContent = block.memberOrder.map(id => byId.get(id)?.name ?? id).join(", ");
            const values = document.createElement("small");
            values.className = "bi-muted";
            values.textContent = block.memberOrder.map(id => {
                const c = byId.get(id);
                return c ? formatNumber(c.effectiveInitiative) : "—";
            }).join(" · ") + " initiative";
            row.append(head, names, values);
            rows.push(row);
        }
        if (preview.cyclicMerge && !standard) {
            const note = document.createElement("small");
            note.className = "bi-muted";
            note.textContent = "The first and last same-side blocks join across the round boundary after round one.";
            rows.push(note);
        }
        this.body.replaceChildren(...rows);
    }
}
