import { parseManualReferences, type ManualReference } from "./manual-reference-model.js";
import type { MonsterCombatStats } from "./monster-combat-stats.js";

const sections = ["Actions", "Attacks", "Traits", "Bonus actions", "Reactions", "Legendary actions", "Lair actions",
    "Mythic actions", "Spellcasting", "Skills", "Creature reference", "Hazards", "Limited uses", "Other"];
const blank = (): ManualReference => ({ id: globalThis.crypto?.randomUUID?.() ?? Date.now()+"-"+Math.random().toString(36).slice(2),
    section: "Actions", name: "", text: "", modifier: "", formula: "", maximum: "", recovery: "", hide: false });

export function createManualReferenceEditor(): HTMLElement {
    const editor = document.createElement("details");
    editor.dataset.role = "manual-combat-reference";
    editor.className = "bi-manual-reference";
    const heading = document.createElement("summary"); heading.textContent = "Encounter-specific actions, traits and notes";
    const help = document.createElement("p"); help.className = "bi-note";
    help.textContent = "Add a custom entry or replace a source entry for this combatant only. Use the exact section and name to replace or hide an entry. Rolls and limited uses are optional.";
    const field = document.createElement("label"); field.className = "bi-field"; field.textContent = "Encounter notes";
    const notes = document.createElement("textarea"); notes.dataset.quickStat = "combat-notes"; notes.maxLength=5000; field.append(notes);
    const saved = document.createElement("input"); saved.type = "hidden"; saved.dataset.quickStat = "manual-reference-json";
    const source = document.createElement("select"); source.dataset.role = "manual-reference-source"; source.setAttribute("aria-label","Source entry to customize");
    const placeholder = document.createElement("option"); placeholder.value=""; placeholder.textContent="Choose source entry"; source.append(placeholder);
    const copy = document.createElement("button"); copy.type="button"; copy.textContent="Customize source entry"; copy.className="btn";
    const add = document.createElement("button"); add.type="button"; add.textContent="Add reference entry"; add.className="btn";
    const rows = document.createElement("div"); rows.className="bi-manual-reference-rows";
    let entries: ManualReference[] = [];
    let writing = false;
    const save = () => { writing=true; saved.value=JSON.stringify(entries);
        saved.dispatchEvent(new Event("change",{bubbles:true})); writing=false; };
    const render = () => {
        rows.replaceChildren();
        for (const entry of entries) {
            const row=document.createElement("section"); row.className="bi-manual-reference-row";
            const entryField = (label: string, k: Exclude<keyof ManualReference,"id"|"hide">, multiline=false) => {
                const wrap=document.createElement("label"); wrap.className="bi-field"; wrap.textContent=label;
                const input=multiline?document.createElement("textarea"):document.createElement("input");
                input.value=entry[k]; input.dataset.referenceField=k; input.setAttribute("aria-label",label);
                input.maxLength=k==="text"?3000:k==="name"?120:k==="section"?80:k==="recovery"?100:40;
                input.addEventListener("input",()=>{entry[k]=input.value;save();}); wrap.append(input); return wrap;
            };
            const sectionField=entryField("Section", "section");
            const list=document.createElement("datalist"); list.id="ref-sections-"+entry.id;
            for(const title of sections){const option=document.createElement("option");option.value=title;list.append(option);}
            sectionField.querySelector("input")!.setAttribute("list",list.id); sectionField.append(list);
            const remove=document.createElement("button"); remove.type="button"; remove.className="btn"; remove.textContent="Remove entry";
            remove.addEventListener("click",()=>{entries=entries.filter(e=>e.id!==entry.id);save();render();});
            const hide=document.createElement("label"); hide.className="bi-inline-check";
            const checkbox=document.createElement("input"); checkbox.type="checkbox"; checkbox.checked=entry.hide;
            checkbox.addEventListener("change",()=>{entry.hide=checkbox.checked;save();}); hide.append(checkbox,"Hide matching source entry");
            row.append(sectionField,entryField("Name","name"),entryField("Description","text",true),
                entryField("Check / attack modifier","modifier"),entryField("Dice formula","formula"),
                entryField("Maximum uses","maximum"),entryField("Recovery","recovery"),hide,remove);
            rows.append(row);
        }
        add.disabled=entries.length>=32; copy.disabled=entries.length>=32;
    };
    saved.addEventListener("input",()=>{if(!writing){entries=parseManualReferences(saved.value);render();}});
    saved.addEventListener("change",()=>{if(!writing){entries=parseManualReferences(saved.value);render();}});
    add.addEventListener("click",()=>{if(entries.length<32){entries.push(blank());save();render();}});
    copy.addEventListener("click",()=>{if(!source.value||entries.length>=32)return;
        const value=JSON.parse(source.value); entries.push({...blank(),...value});save();render();});
    editor.append(heading,help,field,saved,source,copy,add,rows);
    render(); return editor;
}
export function updateManualReferenceSource(editor: HTMLElement, stats: MonsterCombatStats): void {
    const select=editor.querySelector<HTMLSelectElement>("[data-role='manual-reference-source']");
    if(!select)return;
    const entries: Array<Partial<ManualReference> & {section:string;name:string}>=(stats.referenceSections??[]).flatMap(s=>s.entries.filter(e=>e.name).map(e=>({
        section:s.title,name:e.name,text:e.text})));
    entries.push(...(stats.attacks??[]).map(a=>({section:"Attacks",name:a.name??a.id,text:a.summary})));
    entries.push(...(stats.referencePools??[]).map(p=>({section:"Limited uses",name:p.name,text:"",maximum:String(p.maximum),recovery:p.recovery})));
    const signature=JSON.stringify(entries); if(select.dataset.signature===signature)return;
    select.dataset.signature=signature; select.replaceChildren(select.options[0]);
    for(const entry of entries){const option=document.createElement("option");option.value=JSON.stringify(entry);option.textContent=entry.section+" · "+entry.name;select.append(option);}
}
