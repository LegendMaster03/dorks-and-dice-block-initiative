import { D20_ROLL_MODES, formatD20Selection, normalizeD20RollMode, rollD20, rollDie, rollModeLabel } from "../dice/roll-selection.js";
import { loadInlineReference } from "../integrations/rules-core/reference-detail.js";
import { signedModifier, type ReferenceLink, type ReferenceRoll, type ReferenceSection } from "../roster/monster-reference-content.js";

export function createReferenceRollMode(document: Document): HTMLElement {
    const label = document.createElement("label");
    label.className = "bi-reference-roll-mode";
    label.textContent = "Roll mode";
    const select = document.createElement("select");
    select.dataset.referenceRollMode = "true";
    select.setAttribute("aria-label", "Statblock roll mode");
    for(const value of D20_ROLL_MODES) {
        const option=document.createElement("option");
        option.value=value; option.textContent=rollModeLabel(value);select.append(option);
    }
    label.append(select);
    return label;
}

export function referenceRollButton(document: Document, context: string, roll: ReferenceRoll,
    result: HTMLElement, root: HTMLElement, identifyRoll = false): HTMLButtonElement {
    const button=document.createElement("button");
    button.type="button"; button.className="btn bi-reference-roll";
    button.textContent=roll.label;
    button.setAttribute("aria-label",`Roll ${context}: ${roll.label}`);
    button.title=`Roll ${context}`;
    const {modifier,dice}=roll;
    button.disabled=!Number.isSafeInteger(modifier)||Math.abs(modifier)>10000||
        Boolean(dice&&(!Number.isSafeInteger(dice.count)||dice.count<1||dice.count>100||
            !Number.isSafeInteger(dice.faces)||dice.faces<2||dice.faces>1000));
    button.addEventListener("click",()=>{
        if(button.disabled)return;
        if(dice){
            const rolls=Array.from({length:dice.count},()=>rollDie("normal",dice.faces).selected);
            const total=rolls.reduce((sum,value)=>sum+value,modifier);
            result.textContent=`${context}: [${rolls.join(", ")}]${modifier?" "+signedModifier(modifier):""} = ${total}${identifyRoll?" · "+roll.label:""}`;
        }else{
            const mode=root.querySelector<HTMLSelectElement>("[data-reference-roll-mode]")?.value;
            const rolled=rollD20(normalizeD20RollMode(mode));
            result.textContent=`${context}: ${formatD20Selection(rolled)} ${signedModifier(modifier)} = ${rolled.selected+modifier}`;
        }
    });
    return button;
}
export function createRollResult(document: Document): HTMLElement {
    const output=document.createElement("output");
    output.className="bi-reference-roll-result"; output.setAttribute("aria-live","polite");
    return output;
}

function renderReferenceLink(document:Document,link:ReferenceLink,root:HTMLElement,rolling:boolean):HTMLElement{
    const details=document.createElement("details");details.className="bi-inline-rule-reference";
    const summary=document.createElement("summary");summary.textContent=link.name;details.append(summary);
    const body=document.createElement("div");body.className="bi-inline-rule-body";details.append(body);
    let loaded=false;
    details.addEventListener("toggle",async()=>{
        if(!details.open||loaded)return;
        body.textContent="Loading rule reference…";
        try{
            const lines=await loadInlineReference(link);
            body.replaceChildren(...lines.map(line=>{
                const p=document.createElement("p");p.textContent=line.text;
                if(rolling&&line.rolls.length){
                    const controls=document.createElement("span");controls.className="bi-reference-rolls";
                    const result=createRollResult(document);
                    for(const roll of line.rolls)controls.append(referenceRollButton(document,link.name,roll,result,root));
                    p.append(controls,result);
                }
                return p;
            }));
            if(!lines.length)body.textContent="No authored information available.";
            loaded=true;
        }catch(error){body.textContent=error instanceof Error?error.message:"Rule reference unavailable.";}
    });
    return details;
}

export function renderReferenceSections(document: Document, sections: ReferenceSection[],
    root: HTMLElement, rolling: boolean): HTMLElement {
    const panel=document.createElement("div");
    panel.className="bi-reference-sections";
    for(const section of sections) {
        if(!section.entries.length)continue;
        const group=document.createElement("section"); group.className="bi-reference-section";
        const title=document.createElement("h4"); title.textContent=section.title;group.append(title);
        for(const entry of section.entries){
            const row=document.createElement("div");row.className="bi-reference-entry";
            if(entry.name){const name=document.createElement("strong");name.textContent=entry.name;row.append(name);}
            if(entry.text){const text=document.createElement("div");text.textContent=entry.text;row.append(text);}
            if(entry.rolls?.length){
                const controls=document.createElement("div");controls.className="bi-reference-rolls";
                // Different damage components must remain independently visible;
                // rolling cold after fire must not erase the fire damage result.
                const independent=entry.rolls.filter(roll=>roll.dice).length>1;
                const results: HTMLElement[]=[];
                const shared=createRollResult(document);
                for(const roll of entry.rolls){
                    if(rolling){
                        const result=independent?createRollResult(document):shared;
                        controls.append(referenceRollButton(document,entry.name||section.title,roll,result,root,independent));
                        if(!results.includes(result))results.push(result);
                    }else {const value=document.createElement("span");value.textContent=roll.label;controls.append(value);}
                }
                row.append(controls,...results);
            }
            for(const link of entry.links??[])row.append(renderReferenceLink(document,link,root,rolling));
            group.append(row);
        }
        panel.append(group);
    }
    return panel;
}
