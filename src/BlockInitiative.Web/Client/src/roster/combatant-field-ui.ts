import { registerAfterRender } from "../render-lifecycle";

let initialized = false;

export function initializeCombatantFieldUi(): void {
    const root = document.getElementById("tool-root");
    if (!(root instanceof HTMLElement) || initialized) return;
    initialized = true;

    installStyles(root);
    registerAfterRender("combatant-fields", 20, () => enhance(root));
    // Combat stats are added later in the lifecycle and may temporarily claim
    // the existing modifier field. Reassert primary-field ownership after
    // those setup enhancements so Mod remains a top-level roster column.
    registerAfterRender("combatant-field-placement", 130, () => enhance(root));
}

function installStyles(root: HTMLElement): void {
    if (root.querySelector("style[data-role='combatant-field-ui-style']")) return;

    const style = document.createElement("style");
    style.dataset.role = "combatant-field-ui-style";
    style.textContent = `
.block-initiative-app .bi-entry-main.bi-primary-fields{
  grid-template-columns:minmax(11rem,1.7fr) minmax(5.5rem,7rem) minmax(6rem,8rem) auto;
}
.block-initiative-app .bi-entry-main.bi-primary-fields.custom{
  grid-template-columns:minmax(10rem,1.4fr) minmax(8rem,1fr) minmax(5.5rem,7rem) minmax(6rem,8rem) auto;
}
.block-initiative-app .bi-entry-main.bi-primary-fields>.bi-field{min-width:0}
.block-initiative-app .bi-entry-main.bi-primary-fields .bi-initiative-modifier input,
.block-initiative-app .bi-entry-main.bi-primary-fields [data-role='initiative-wrap']>input{max-width:8rem}
.block-initiative-app details[data-role='internal-combatant-fields']{display:none!important}
.block-initiative-app .bi-combatant-assignment{grid-column:1/-1;min-width:0;font-size:.8rem}
.block-initiative-app .bi-combatant-assignment summary{cursor:pointer;font-weight:650;overflow-wrap:anywhere}
.block-initiative-app .bi-combatant-assignment-fields{display:grid;gap:.45rem;grid-template-columns:repeat(2,minmax(0,1fr));padding:.35rem 0}
.block-initiative-app .bi-combatant-assignment-fields small{grid-column:1/-1}
.block-initiative-app .bi-combatant-assignment-fields .bi-field{min-width:0}
.block-initiative-app .bi-combatant-assignment-fields input,.block-initiative-app .bi-combatant-assignment-fields select{max-width:100%;width:100%}
@media(max-width:800px){
  .block-initiative-app .bi-entry-main.bi-primary-fields,
  .block-initiative-app .bi-entry-main.bi-primary-fields.custom{grid-template-columns:minmax(10rem,1fr) minmax(5.5rem,7rem) minmax(6rem,8rem) auto}
  .block-initiative-app .bi-entry-main.bi-primary-fields.custom [data-field='custom-side']{grid-column:1/-1}
}
@media(max-width:560px){
  .block-initiative-app .bi-entry-main.bi-primary-fields,
  .block-initiative-app .bi-entry-main.bi-primary-fields.custom{grid-template-columns:1fr 1fr}
  .block-initiative-app .bi-entry-main.bi-primary-fields [data-role='name-field'],
  .block-initiative-app .bi-entry-main.bi-primary-fields.custom [data-field='custom-side']{grid-column:1/-1}
  .block-initiative-app .bi-entry-main.bi-primary-fields>button{justify-self:start}
}
`;
    root.prepend(style);
}

function enhance(root: HTMLElement): void {
    for (const card of root.querySelectorAll<HTMLElement>(".bi-entry[data-id]")) {
        const main = card.querySelector<HTMLElement>(".bi-entry-main");
        const initiativeWrap = card.querySelector<HTMLElement>("[data-role='initiative-wrap']");
        const modifierInput = card.querySelector<HTMLInputElement>("[data-field='modifier']");
        const blockTypeInput = card.querySelector<HTMLSelectElement>("[data-field='block-type']");
        const controllerInput = card.querySelector<HTMLSelectElement>("[data-field='controller']");
        const sideInput=card.querySelector<HTMLInputElement>("[data-field='combat-side']");
        const rulesReferenceInput = card.querySelector<HTMLInputElement>("[data-field='rules-reference']");
        const details = blockTypeInput?.closest("details");

        if (!main || !initiativeWrap || !modifierInput || !blockTypeInput || !controllerInput || !rulesReferenceInput || !(details instanceof HTMLDetailsElement)) continue;

        const modifierField = modifierInput.closest<HTMLElement>(".bi-field");
        const blockTypeField = blockTypeInput.closest<HTMLElement>(".bi-field");
        const controllerField = controllerInput.closest<HTMLElement>(".bi-field");
        const rulesReferenceField = rulesReferenceInput.closest<HTMLElement>(".bi-field");
        if (!modifierField || !blockTypeField || !controllerField || !rulesReferenceField) continue;

        card.dataset.primaryFieldsReady = "true";
        main.classList.add("bi-primary-fields");

        modifierField.classList.add("bi-initiative-modifier");
        const modifierLabel = modifierField.querySelector("label");
        if (modifierLabel) modifierLabel.textContent = "Initiative modifier";
        modifierInput.placeholder = "e.g. +2";
        if (modifierField.parentElement !== main || modifierField.nextElementSibling !== initiativeWrap) {
            initiativeWrap.before(modifierField);
        }

        blockTypeField.hidden = true;
        const sideField=sideInput?.closest<HTMLElement>(".bi-field");
        if(sideInput&&sideField){
            let assignment=card.querySelector<HTMLDetailsElement>(":scope > [data-role='combatant-assignment']");
            if(!assignment){
                assignment=document.createElement("details");assignment.dataset.role="combatant-assignment";
                assignment.className="bi-combatant-assignment";
                const summary=document.createElement("summary");summary.textContent="Side / controller";
                const body=document.createElement("div");body.className="bi-combatant-assignment-fields";
                const note=document.createElement("small");note.textContent="Leave the side blank to use its roster side. Assign a controller only when this combatant follows another combatant’s initiative placement. Standard Initiative keeps separate turns.";
                body.append(note,sideField,controllerField);assignment.append(summary,body);card.append(assignment);
                sideInput.maxLength=120;sideInput.setAttribute("aria-label","Combat side override");
                controllerInput.setAttribute("aria-label","Acts with controller");
            }
            const value=sideInput.value.trim();
            const label=assignment.querySelector("summary");
            const controller=controllerInput.selectedOptions[0]?.textContent??"";
            const text=["Side / controller",value,controllerInput.value?controller:""].filter(Boolean).join(" · ");
            if(label&&label.textContent!==text)label.textContent=text;
            controllerField.hidden=false;
        }else controllerField.hidden=true;
        rulesReferenceField.hidden = true;
        details.dataset.role = "internal-combatant-fields";
        details.hidden = true;
    }
}
