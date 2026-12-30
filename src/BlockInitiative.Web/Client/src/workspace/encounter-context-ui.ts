/** Compact setup context. The campaign and catalog controls keep their
 * existing ownership; this disclosure only arranges and summarizes them. */
export function renderEncounterContext(setup: HTMLElement): void {
    const panel = setup.querySelector<HTMLElement>(":scope > [data-role='encounter-context']");
    if (!panel) return;
    const body = panel.querySelector<HTMLElement>("[data-role='encounter-context-body']")!;
    const toggle = panel.querySelector<HTMLButtonElement>("[data-action='toggle-encounter-context']")!;
    if (toggle.dataset.ready !== "true") {
        toggle.dataset.ready = "true";
        toggle.onclick = () => {
            body.hidden = !body.hidden;
            toggle.setAttribute("aria-expanded", String(!body.hidden));
            toggle.textContent = body.hidden ? "Change" : "Done";
        };
    }
    const campaign = body.querySelector<HTMLSelectElement>("[data-role='campaign-select']");
    const source = body.querySelector<HTMLSelectElement>("[data-role='statblock-source']");
    const campaignVisible = Boolean(campaign && !campaign.closest<HTMLElement>(".bi-campaign-panel")?.hidden);
    const sourceVisible = Boolean(source && !source.closest<HTMLElement>("[data-role='statblock-source-control']")?.hidden);
    panel.hidden = !campaignVisible && !sourceVisible;

    const summarize = (selector: string, label: string, control: HTMLSelectElement | null, visible: boolean, override?: string) => {
        const node = panel.querySelector<HTMLElement>(selector)!;
        node.hidden = !visible;
        const choice = override ?? control?.selectedOptions[0]?.textContent?.trim() ?? "";
        const text = choice ? label + ": " + choice : "";
        if (node.textContent !== text) node.textContent = text;
    };
    const accessState = setup.closest<HTMLElement>("#tool-root")?.dataset.campaignCatalogState;
    const campaignStatus = accessState === "loading" ? "Checking access…" : accessState === "error" ? "Access unavailable" : undefined;
    summarize("[data-role='context-campaign-summary']", "Campaign", campaign, campaignVisible, campaignStatus);
    summarize("[data-role='context-source-summary']", "Source", source, sourceVisible);
}
