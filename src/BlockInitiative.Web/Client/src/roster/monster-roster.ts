import { readProcedure } from "../combat/combatant-procedure-ui.js";
/**
 * Owns monster search, template selection, and roster-card population.
 * The service requests canonical monster data from Rules Core and delegates
 * encounter group membership to the roster controller.
 */

import {
    announceTemplateLink,
    loadMonsterTemplate,
    loadSavedMonsterTemplate,
    searchRulesCoreMonsters
} from "../integrations/rules-core/monsters";
import type {
    MonsterSearchMatch,
    MonsterTemplate
} from "../integrations/rules-core/monsters";
import { nativeRulesetId, statblockSources, isStatblockSourceId } from "../integrations/rules-core/client";
import type { StatblockSourceId } from "../integrations/rules-core/client";
import { parseTemplateIdentity, scaledSetupHealth } from "../integrations/rules-core/statblock-reference.js";
import { formatSigned } from "../application/presentation";

export type MonsterRosterCallbacks = {
    addEnemyToGroup: (
        group: HTMLElement,
        template: MonsterTemplate,
        focus: boolean
    ) => HTMLElement;
    updateGroupSummary: (group: HTMLElement) => void;
    refreshControllers: () => void;
    changed: () => void;
    showError: (error: unknown) => void;
};

export class MonsterRosterService {
    private readonly templates = new Map<string, MonsterTemplate>();
    private readonly searchSequences =
        new WeakMap<HTMLElement, number>();
    private searchEnabled = false;
    private searchSource: StatblockSourceId = nativeRulesetId;
    private sourceRevision = 0;

    public constructor(
        private readonly callbacks: MonsterRosterCallbacks
    ) {
    }

    public setSearchEnabled(enabled: boolean): void {
        this.searchEnabled = enabled;
    }

    public setSearchSource(source: StatblockSourceId, root: HTMLElement): void {
        if (this.searchSource === source) return;
        this.searchSource = source;
        this.sourceRevision++;
        for (const results of root.querySelectorAll<HTMLElement>("[data-role='monster-results']")) {
            results.hidden = true;
            results.replaceChildren();
        }
    }

    public attachAutocomplete(card: HTMLElement): void {
        card.addEventListener("block-initiative:restore-template-options", () => {
            this.showSelectedSource(card);
            const id = card.dataset.templateId;
            if (!id?.includes("?level=")) return;
            const controls = query<HTMLElement>("[data-role='scaled-statblock']", card);
            if (controls.querySelector("details, [data-open-saved-reference]")) return;
            const open = document.createElement("button");
            open.type = "button";
            open.dataset.openSavedReference = "true";
            open.className = "btn btn-sm btn-outline-secondary";
            open.textContent = "Scaled statblock";
            open.onclick = async () => {
                open.disabled = true;
                try {
                    const template = await loadSavedMonsterTemplate(id);
                    if (!template?.reference) throw new Error("The saved statblock is no longer available.");
                    if (!card.isConnected || card.dataset.templateId !== id || !open.isConnected) return;
                    this.templates.set(card.dataset.id ?? "", template);
                    open.remove();
                    this.renderReferenceOptions(card, controls, template);
                    controls.querySelector("details")?.setAttribute("open", "");
                    controls.querySelector("summary")?.focus({ preventScroll: true });
                } catch (error) {
                    this.callbacks.showError(error);
                } finally {
                    open.disabled = false;
                }
            };
            controls.hidden = false;
            controls.append(open);
        });
        const input = field<HTMLInputElement>(card, "name");
        const box = query<HTMLElement>(
            "[data-role='monster-results']",
            card);
        let timer: number | null = null;

        input.addEventListener("input", () => {
            const templateNameUpdate =
                card.dataset.templateNameUpdate === "true";
            const template =
                this.templates.get(card.dataset.id ?? "");
            if (card.dataset.templateId
                && !templateNameUpdate
                && (!template
                    || input.value.trim()
                        !== this.renderedMonsterName(card, template))) {
                this.removeCard(card);
                this.clearMonsterMetadata(card);
            }

            const sequence =
                (this.searchSequences.get(card) ?? 0) + 1;
            this.searchSequences.set(card, sequence);

            if (timer !== null) window.clearTimeout(timer);

            box.hidden = true;
            box.replaceChildren();

            if (templateNameUpdate) return;

            const queryText = input.value.trim();
            if (!this.searchEnabled || queryText.length < 2) {
                return;
            }
            const sourceRevision = this.sourceRevision;
            timer = window.setTimeout(
                () => void this.renderMonsterMatches(
                    card,
                    queryText,
                    sequence,
                    sourceRevision),
                180);
        });

        input.addEventListener("blur", () => {
            window.setTimeout(() => {
                box.hidden = true;
            }, 160);
        });
    }

    public applyTemplate(
        card: HTMLElement,
        template: MonsterTemplate,
        cloning: boolean,
        referenceOnly = false
    ): void {
        const id = card.dataset.id ?? "";
        this.templates.set(id, template);
        card.dataset.templateId = template.match.id;
        this.showSelectedSource(card);
        if (!referenceOnly) card.dataset.autoName = "true";

        const group =
            card.closest<HTMLElement>(".bi-tactical-group");

        if (!cloning && !referenceOnly) {
            field<HTMLInputElement>(card, "name").value =
                template.name;
        }

        if (!referenceOnly && template.initiativeModifier !== null) {
            field<HTMLInputElement>(
                card,
                "modifier").value =
                String(template.initiativeModifier);
        }

        field<HTMLInputElement>(
            card,
            "rules-reference").value = template.match.id;

        const meta = query<HTMLElement>(
            "[data-role='monster-meta']",
            card);
        const facts = [
            template.maxHp !== null
                ? `HP ${template.maxHp}`
                : null,
            template.armorClass
                ? `AC ${template.armorClass}`
                : null,
            template.touchArmorClass
                ? `Touch ${template.touchArmorClass}`
                : null,
            template.flatFootedArmorClass
                ? `Flat-Footed ${template.flatFootedArmorClass}`
                : null,
            template.initiativeModifier !== null
                ? `Init ${formatSigned(template.initiativeModifier)}`
                : null,
            template.challengeRating
                ? `CR ${template.challengeRating}`
                : null,
            template.reference
                ? `${template.reference.origin ? "NPC class level" : "Level"} ${template.reference.level}` : null,
            isStatblockSourceId(template.match.rulesetId)
                ? statblockSources[template.match.rulesetId].label : template.match.rulesetId
        ].filter((value): value is string => Boolean(value));

        meta.dataset.summary = `Rules Core: ${facts.join(" · ")}`;
        meta.textContent = meta.dataset.summary;
        meta.hidden = false;
        const controls = query<HTMLElement>("[data-role='scaled-statblock']", card);
        controls.replaceChildren();
        controls.hidden = !template.reference;
        if (template.reference) this.renderReferenceOptions(card, controls, template);


        const actions = query<HTMLElement>(
            "[data-role='template-actions']",
            card);
        const clone = query<HTMLButtonElement>(
            "[data-action='clone-monster']",
            card);
        clone.textContent = `+ Another ${template.name}`;
        clone.onclick = () => {
            const parentGroup =
                card.closest<HTMLElement>(".bi-tactical-group");
            if (parentGroup) {
                this.cloneIntoGroup(parentGroup, template);
            }
        };
        actions.hidden = !group;

        if (group) {
            if (!referenceOnly) this.assignInstanceNames(group, template.match.id, template.name);
            this.callbacks.updateGroupSummary(group);
        }

        if (!referenceOnly) this.hydrateEnemyHealth(card, template.maxHp);
        this.callbacks.refreshControllers();
        this.callbacks.changed();
    }

    private renderReferenceOptions(card: HTMLElement, controls: HTMLElement, template: MonsterTemplate): void {
        const reference = template.reference!;
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = "Scaled statblock";
        details.append(summary);
        const fields = document.createElement("div");
        fields.className = "bi-scaled-statblock-fields";
        const facts = document.createElement("p");
        facts.className = "bi-scaled-statblock-facts";
        facts.textContent = [
            `${reference.origin ? "NPC class level" : "Level"} ${reference.level}`,
            reference.origin ? `Origin: ${readableOrigin(reference.origin)}` : null,
            reference.stats.maxHp === null ? null : `HP ${reference.stats.maxHp}`,
            reference.stats.armorClass === null ? null : `AC ${reference.stats.armorClass}`
        ].filter(Boolean).join(" · ");
        details.append(facts, fields);
        if (reference.stats.referenceNotes?.length) {
            const list = document.createElement("ul");
            for (const note of reference.stats.referenceNotes) {
                const row = document.createElement("li");
                row.textContent = note;
                list.append(row);
            }
            details.append(list);
        }

        const level = document.createElement("input");
        level.type = "number";
        level.min = String(reference.minimumLevel);
        level.max = String(reference.maximumLevel);
        level.step = "1";
        level.required = true;
        level.value = String(reference.level);
        const label = document.createElement("label");
        label.textContent = reference.origin ? "NPC class level " : "Creature level ";
        label.append(level);
        const presets = document.createElement("select");
        presets.setAttribute("aria-label", "Preset");
        if (reference.presets.length) {
            const custom = document.createElement("option");
            custom.textContent = "Custom level";
            custom.value = "";
            presets.append(custom);
            for (const preset of reference.presets) {
                const option = document.createElement("option");
                option.value = preset.id;
                option.textContent = `${preset.name} (level ${preset.totalLevel})`;
                presets.append(option);
            }
            presets.value = reference.preset ?? "";
            presets.addEventListener("change", () => {
                const selected = reference.presets.find(p => p.id === presets.value);
                if (selected) level.value = String(selected.totalLevel);
            });
            const presetLabel = document.createElement("label");
            presetLabel.textContent = "Preset ";
            presetLabel.append(presets);
            fields.append(presetLabel);
        }
        const button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-sm btn-outline-secondary";
        button.textContent = "Update statblock";
        const hint = document.createElement("p");
        hint.textContent = "In setup, updates default HP and initiative modifier. Keeps damage, custom values, and initiative rolls.";
        button.onclick = async () => {
            if (!level.reportValidity() || !this.searchEnabled) return;
            if (readProcedure(card).type !== "standard") { hint.textContent="Switch to Standard before changing the creature level or preset, then apply its new procedure."; return; }
            button.disabled = true;
            try {
                const currentId = card.dataset.templateId;
                const next = await loadMonsterTemplate(template.match, {
                    level: Number(level.value), preset: presets.value || undefined,
                    origin: reference.origin
                });
                if (card.isConnected && this.searchEnabled && card.dataset.templateId === currentId
                    && this.templates.get(card.dataset.id ?? "") === template) {
                    this.updateSetupDefaults(card, template, next);
                    this.applyTemplate(card, next, false, true);
                    controls.querySelector("details")?.setAttribute("open", "");
                }
            } catch (error) {
                this.callbacks.showError(error);
            } finally {
                button.disabled = false;
            }
        };
        fields.append(label, button);
        details.append(hint);
        controls.append(details);
    }

    private updateSetupDefaults(card: HTMLElement, previous: MonsterTemplate, next: MonsterTemplate): void {
        const setup = card.closest<HTMLElement>("[data-role='setup']");
        if (!setup || setup.hidden || setup.querySelector("[data-role='running-edit-note']:not([hidden])")) return;
        const panel = card.querySelector<HTMLElement>("[data-combat-setup='standard']");
        if (panel) {
            const maximum = findLabeledNumber(panel, "Max HP");
            const current = findLabeledNumber(panel, "Current HP");
            const health = scaledSetupHealth(current?.valueAsNumber ?? NaN, maximum?.valueAsNumber ?? NaN,
                previous.maxHp, next.maxHp);
            if (health) {
                setLabeledNumber(panel, "Max HP", health.maximum);
                setLabeledNumber(panel, "Current HP", health.current);
            }
        }
        const modifier = field<HTMLInputElement>(card, "modifier");
        if (next.initiativeModifier !== null && (modifier.value === ""
            || modifier.valueAsNumber === previous.initiativeModifier)) {
            modifier.value = String(next.initiativeModifier);
            modifier.dispatchEvent(new Event("input", { bubbles: true }));
        }
    }

    public clonePrimaryMonster(group: HTMLElement): void {
        const members = Array.from(
            group.querySelectorAll<HTMLElement>(
                ".bi-entry[data-id]"));
        const templates = members
            .map(card =>
                this.templates.get(card.dataset.id ?? ""))
            .filter(
                (value): value is MonsterTemplate =>
                    Boolean(value));

        if (!templates.length) return;

        const templateId = templates[0].match.id;
        if (!templates.every(
            template => template.match.id === templateId)) {
            return;
        }

        this.cloneIntoGroup(group, templates[0]);
    }

    public commonTemplate(
        members: readonly HTMLElement[]
    ): MonsterTemplate | null {
        const templates = members
            .map(card =>
                this.templates.get(card.dataset.id ?? ""))
            .filter(
                (value): value is MonsterTemplate =>
                    Boolean(value));

        if (templates.length !== members.length
            || templates.length === 0) {
            return null;
        }

        const id = templates[0].match.id;
        return templates.every(
            template => template.match.id === id)
            ? templates[0]
            : null;
    }

    public removeCard(card: HTMLElement): void {
        this.templates.delete(card.dataset.id ?? "");
    }

    private async renderMonsterMatches(
        card: HTMLElement,
        queryText: string,
        sequence: number,
        sourceRevision: number
    ): Promise<void> {
        const box = query<HTMLElement>(
            "[data-role='monster-results']",
            card);

        if (sourceRevision !== this.sourceRevision) return;
        try {
            const matches =
                await searchRulesCoreMonsters(queryText, 8, this.searchSource);

            if (sourceRevision !== this.sourceRevision || sequence
                    !== (this.searchSequences.get(card) ?? 0)
                || field<HTMLInputElement>(
                    card,
                    "name").value.trim()
                    !== queryText) {
                return;
            }

            box.replaceChildren();
            if (!matches.length) {
                const empty = document.createElement("div");
                empty.className = "p-2 bi-muted";
                empty.textContent =
                    "No Rules Core monster matches. "
                    + "You can keep the manual name.";
                box.append(empty);
            } else {
                for (const match of matches) {
                    box.append(
                        this.monsterMatchButton(
                            card,
                            match));
                }
            }

            box.hidden = false;
        } catch (error) {
            if (sourceRevision !== this.sourceRevision || sequence
                !== (this.searchSequences.get(card) ?? 0)) {
                return;
            }

            box.replaceChildren();
            const warning = document.createElement("div");
            warning.className = "p-2 bi-muted";
            warning.textContent =
                error instanceof Error
                    ? error.message
                    : "Rules Core search is unavailable.";
            box.append(warning);
            box.hidden = false;
        }
    }

    private monsterMatchButton(
        card: HTMLElement,
        match: MonsterSearchMatch
    ): HTMLButtonElement {
        const button = document.createElement("button");
        button.type = "button";

        const title = document.createElement("strong");
        title.textContent = match.displayName;

        const detail = document.createElement("small");
        detail.textContent = isStatblockSourceId(match.rulesetId)
            ? statblockSources[match.rulesetId].label : match.rulesetId;

        button.append(title, detail);
        button.onmousedown =
            event => event.preventDefault();

        button.onclick = async () => {
            const input =
                field<HTMLInputElement>(card, "name");
            const expectedCardId =
                card.dataset.id ?? "";
            const expectedName =
                input.value.trim();
            const selectionSequence =
                (this.searchSequences.get(card) ?? 0) + 1;
            this.searchSequences.set(
                card,
                selectionSequence);

            const sourceRevision = this.sourceRevision;
            button.disabled = true;
            try {
                const template =
                    await loadMonsterTemplate(match, undefined, false);
                if (!card.isConnected
                    || sourceRevision !== this.sourceRevision
                    || card.dataset.id !== expectedCardId
                    || this.searchSequences.get(card)
                        !== selectionSequence
                    || input.value.trim() !== expectedName) {
                    return;
                }

                announceTemplateLink(template);
                this.applyTemplate(
                    card,
                    template,
                    false);
                query<HTMLElement>(
                    "[data-role='monster-results']",
                    card).hidden = true;
            } catch (error) {
                if (sourceRevision === this.sourceRevision) this.callbacks.showError(error);
            } finally {
                button.disabled = false;
            }
        };

        return button;
    }

    private cloneIntoGroup(
        group: HTMLElement,
        template: MonsterTemplate
    ): void {
        if (!group.classList.contains(
            "bi-other-side-block")) {
            this.callbacks.addEnemyToGroup(
                group,
                template,
                false);
            return;
        }

        const before = new Set(
            Array.from(
                group.querySelectorAll<HTMLElement>(
                    ".bi-entry[data-id]"))
                .map(card => card.dataset.id));

        group.querySelector<HTMLButtonElement>(
            "[data-side-action='add-member']")
            ?.click();

        const target = Array.from(
            group.querySelectorAll<HTMLElement>(
                ".bi-entry[data-id]"))
            .find(card =>
                Boolean(card.dataset.id)
                && !before.has(card.dataset.id));

        if (target) {
            this.applyTemplate(
                target,
                template,
                true);
        }
    }

    private showSelectedSource(card: HTMLElement): void {
        const label = query<HTMLElement>("[data-role='selected-statblock-source']", card);
        const rulesetId = parseTemplateIdentity(card.dataset.templateId ?? "")?.rulesetId;
        label.hidden = !rulesetId;
        label.textContent = rulesetId ? statblockSources[rulesetId].label : "";
    }

    private clearMonsterMetadata(card: HTMLElement): void {
        delete card.dataset.templateId;
        this.showSelectedSource(card);
        delete card.dataset.instanceNumber;

        field<HTMLInputElement>(
            card,
            "rules-reference").value = "";

        const meta = query<HTMLElement>(
            "[data-role='monster-meta']",
            card);
        meta.hidden = true;
        meta.textContent = "";
        delete meta.dataset.summary;
        const controls = query<HTMLElement>("[data-role='scaled-statblock']", card);
        controls.hidden = true;
        controls.replaceChildren();

        query<HTMLElement>(
            "[data-role='template-actions']",
            card).hidden = true;

        const group =
            card.closest<HTMLElement>(".bi-tactical-group");
        if (group) {
            this.callbacks.updateGroupSummary(group);
        }
    }

    private assignInstanceNames(
        group: HTMLElement,
        templateId: string,
        baseName: string
    ): void {
        const matching = Array.from(
            group.querySelectorAll<HTMLElement>(".bi-entry"))
            .filter(card =>
                card.dataset.templateId === templateId);

        if (matching.length < 2) return;

        let next = Math.max(
            0,
            ...matching.map(card =>
                Number(card.dataset.instanceNumber ?? 0))) + 1;

        for (const card of matching) {
            if (!card.dataset.instanceNumber) {
                card.dataset.instanceNumber =
                    String(next++);
            }
        }

        const sorted = [...matching].sort(
            (left, right) =>
                Number(left.dataset.instanceNumber)
                - Number(right.dataset.instanceNumber));

        if (sorted.length >= 2
            && Number(sorted[0].dataset.instanceNumber) > 1) {
            sorted[0].dataset.instanceNumber = "1";
        }

        for (const card of sorted) {
            if (card.dataset.autoName === "true") {
                field<HTMLInputElement>(
                    card,
                    "name").value =
                    `${baseName} ${card.dataset.instanceNumber}`;
            }
        }
    }

    private renderedMonsterName(
        card: HTMLElement,
        template: MonsterTemplate
    ): string {
        return card.dataset.instanceNumber
            ? `${template.name} ${card.dataset.instanceNumber}`
            : template.name;
    }

    private hydrateEnemyHealth(
        card: HTMLElement,
        maxHp: number | null
    ): void {
        if (maxHp === null) return;

        let attempts = 0;
        const apply = () => {
            const panel =
                card.querySelector<HTMLElement>(
                    "[data-combat-setup='standard']");

            if (!panel) {
                if (attempts++ < 8) {
                    window.setTimeout(apply, 0);
                }
                return;
            }

            setLabeledNumber(panel, "Max HP", maxHp);
            setLabeledNumber(panel, "Current HP", maxHp);
        };

        window.setTimeout(apply, 0);
    }
}

function readableOrigin(id: string): string {
    return id.split(".").slice(1).reverse().join(" ").replace(/-/g, " ")
        .replace(/\b\w/g, character => character.toUpperCase());
}

function findLabeledNumber(scope: HTMLElement, labelText: string): HTMLInputElement | null {
    for (const wrapper of scope.querySelectorAll<HTMLElement>(".bi-field")) {
        if (wrapper.querySelector("label")?.textContent?.trim() !== labelText) continue;
        const input = wrapper.querySelector<HTMLInputElement>("input[type='number']");
        if (input) return input;
    }
    return null;
}

function setLabeledNumber(scope: HTMLElement, labelText: string, value: number): void {
    const input = findLabeledNumber(scope, labelText);
    if (!input) return;
    input.value = String(value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
}

function query<T extends Element>(
    selector: string,
    scope: ParentNode
): T {
    const element = scope.querySelector(selector);
    if (!(element instanceof Element)) {
        throw new Error(`Missing ${selector}`);
    }
    return element as T;
}

function field<T extends HTMLElement>(
    card: HTMLElement,
    name: string
): T {
    const element =
        card.querySelector(`[data-field='${name}']`);
    if (!(element instanceof HTMLElement)) {
        throw new Error(`Missing ${name}`);
    }
    return element as T;
}
