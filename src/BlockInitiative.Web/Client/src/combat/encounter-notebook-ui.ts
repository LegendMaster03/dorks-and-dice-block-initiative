import { addEncounterCounter, readEncounterNotebook, removeEncounterCounter, setEncounterCounter, updateEncounterNotebook } from "./encounter-notebook.js";
import { requestEnhancement } from "../render-lifecycle.js";

function changed():void{
    window.dispatchEvent(new Event("block-initiative:combat-state-change"));
    requestEnhancement();
}

/** Compact encounter reference available in preparation and combat. The body
 * scrolls independently so extensive DM notes do not cover the turn order. */
export function renderEncounterNotebook(host:HTMLElement,hidden=false,setup=false):void{
    let panel=host.querySelector<HTMLDetailsElement>(":scope > [data-role='encounter-notebook']");
    if(!panel){
        panel=document.createElement("details");panel.dataset.role="encounter-notebook";panel.className="bi-encounter-notebook";
        const summary=document.createElement("summary");panel.append(summary);
        const body=document.createElement("div");body.className="bi-notebook-body";
        const phase=document.createElement("input");phase.type="text";phase.maxLength=100;phase.placeholder="Optional encounter phase";
        phase.setAttribute("aria-label","Encounter phase"); const phaseLabel=document.createElement("label");phaseLabel.textContent="Phase";phaseLabel.append(phase);
        const notes=document.createElement("textarea");notes.maxLength=12000;notes.rows=3;notes.setAttribute("aria-label","Encounter-wide notes");
        notes.placeholder="Tactics, phase transitions, hazards or other shared reference.";
        const notesLabel=document.createElement("label");notesLabel.textContent="Encounter-wide notes";notesLabel.append(notes);
        phase.addEventListener("input",()=>{updateEncounterNotebook("phase",phase.value);changed();});
        notes.addEventListener("input",()=>{updateEncounterNotebook("notes",notes.value);changed();});
        const counters=document.createElement("div");counters.dataset.role="encounter-counters";
        const form=document.createElement("div");form.className="bi-notebook-counter-form";
        const name=document.createElement("input");name.type="text";name.maxLength=100;name.placeholder="Counter name";name.setAttribute("aria-label","New encounter counter name");
        const value=document.createElement("input");value.type="number";value.min="-1000000";value.max="1000000";value.step="1";value.value="0";value.setAttribute("aria-label","New encounter counter value");
        const add=document.createElement("button");add.type="button";add.className="btn btn-sm";add.textContent="Add counter";
        const error=document.createElement("small");error.setAttribute("role","status");
        add.onclick=()=>{
            if(!value.value.trim()||!addEncounterCounter(name.value,Number(value.value))){
                error.textContent="Enter a name and a whole number; maximum 24 counters.";return;
            }
            name.value="";value.value="0";error.textContent="";changed();
        };
        form.append(name,value,add,error);body.append(phaseLabel,notesLabel,counters,form);panel.append(body);
        if(setup){const context=host.querySelector(":scope > [data-role='encounter-context']");if(context)context.after(panel);else host.prepend(panel);}else host.append(panel);
    }
    panel.hidden=hidden;
    const snapshot=readEncounterNotebook();
    const summary=panel.querySelector("summary")!;
    const counterSummary=snapshot.counters.slice(0,6).map(c=>c.name+": "+c.value).join(" · ");
    summary.textContent="Encounter notes & counters"+(snapshot.phase?" · "+snapshot.phase:"")+
        (counterSummary?" · "+counterSummary+(snapshot.counters.length>6?" · +"+(snapshot.counters.length-6)+" more":""):"");
    const phase=panel.querySelector<HTMLInputElement>("[aria-label='Encounter phase']")!;
    const notes=panel.querySelector<HTMLTextAreaElement>("[aria-label='Encounter-wide notes']")!;
    if(phase!==document.activeElement&&phase.value!==snapshot.phase)phase.value=snapshot.phase;
    if(notes!==document.activeElement&&notes.value!==snapshot.notes)notes.value=snapshot.notes;
    const list=panel.querySelector<HTMLElement>("[data-role='encounter-counters']")!;
    const signature=JSON.stringify(snapshot.counters.map(c=>({id:c.id,name:c.name})));
    if(list.dataset.signature!==signature){
        list.replaceChildren();list.dataset.signature=signature;
        for(const counter of snapshot.counters){
            const row=document.createElement("div");row.className="bi-notebook-counter";row.dataset.counterId=counter.id;
            const label=document.createElement("span");label.textContent=counter.name;
            const input=document.createElement("input");input.type="number";input.min="-1000000";input.max="1000000";input.step="1";
            input.setAttribute("aria-label",counter.name+" counter");
            input.value=String(counter.value);
            input.onchange=()=>{
                if(input.value.trim()&&setEncounterCounter(counter.id,Number(input.value))){changed();return;}
                input.reportValidity();input.value=String(readEncounterNotebook().counters.find(c=>c.id===counter.id)?.value??0);
            };
            const adjust=(amount:number)=>{
                const value=readEncounterNotebook().counters.find(c=>c.id===counter.id)?.value??0;
                if(setEncounterCounter(counter.id,value+amount))changed();
            };
            const button=(name:string,caption:string,callback:()=>void)=>{
                const b=document.createElement("button");b.type="button";b.className="btn btn-sm";b.textContent=caption;
                b.setAttribute("aria-label",name+" "+counter.name);b.onclick=callback;return b;
            };
            row.append(label,button("Decrease","−",()=>adjust(-1)),input,button("Increase","+",()=>adjust(1)),
                button("Remove","Remove",()=>{removeEncounterCounter(counter.id);changed();}));list.append(row);
        }
    }
    for(const item of snapshot.counters){
        const input=list.querySelector<HTMLInputElement>(`[data-counter-id="${item.id}"] input`);
        if(input&&input!==document.activeElement)input.value=String(item.value);
    }
}
