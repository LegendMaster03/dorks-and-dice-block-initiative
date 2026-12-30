import { createFollowUp, followUpDue, readFollowUps, removeFollowUp, resolveFollowUp, type FollowUpTiming } from "./combat-follow-ups.js";
import { requestEnhancement } from "../render-lifecycle.js";

type Actor={id:string;name:string;order:number};
const timingOptions: Array<[FollowUpTiming,string]>=[
    ["manual","Manual trigger (e.g. readied action)"],["round","At round"],["turn-start","At start of turn"],
    ["turn-end","Before ending turn"],["damage","Whenever damage is recorded"]
];
function changed():void {
    window.dispatchEvent(new Event("block-initiative:combat-state-change"));
    requestEnhancement();
}

/** Small global queue under the current turn, so reminders on other actors
 * are visible without having to inspect each creature. */
export function renderCombatFollowUps(
    title:HTMLElement,actors:Actor[],round:number,activeOrder:number,selectedId:string|null,hidden:boolean
):void{
    let panel=title.querySelector<HTMLElement>(":scope > [data-role='combat-follow-ups']");
    if(!panel){
        panel=document.createElement("section");panel.dataset.role="combat-follow-ups";panel.className="bi-combat-follow-ups";
        const details=document.createElement("details");
        const summary=document.createElement("summary");summary.dataset.role="follow-up-summary";
        const list=document.createElement("div");list.dataset.role="follow-up-list";
        const add=document.createElement("button");add.type="button";add.className="btn btn-sm";add.textContent="+ Follow-up";
        const form=document.createElement("div");form.dataset.role="follow-up-form";form.hidden=true;
        const actor=document.createElement("select");actor.setAttribute("aria-label","Follow-up combatant");
        const text=document.createElement("input");text.setAttribute("aria-label","Follow-up description");text.placeholder="What must the DM remember?";text.maxLength=500;
        const timing=document.createElement("select");timing.setAttribute("aria-label","Follow-up timing");
        for(const [value,label] of timingOptions)timing.append(new Option(label,value));
        const dueRound=document.createElement("input");dueRound.type="number";dueRound.min="1";dueRound.max="1000000";dueRound.step="1";dueRound.setAttribute("aria-label","Due round");dueRound.value=String(round);
        const roundLabel=document.createElement("label");roundLabel.textContent="Due round";roundLabel.append(dueRound);roundLabel.hidden=true;
        timing.onchange=()=>roundLabel.hidden=timing.value==="manual"||timing.value==="damage";
        const save=document.createElement("button");save.type="button";save.className="btn btn-sm btn-primary";save.textContent="Add follow-up";
        const cancel=document.createElement("button");cancel.type="button";cancel.className="btn btn-sm";cancel.textContent="Cancel";
        const error=document.createElement("small");error.setAttribute("role","status");
        form.append(actor,text,timing,roundLabel,save,cancel,error);details.append(summary,list,form);
        const due=document.createElement("div");due.dataset.role="follow-up-due";due.setAttribute("aria-live","polite");
        panel.append(add,details,due);title.append(panel);
        add.onclick=()=>{details.hidden=false;details.open=true;form.hidden=false;const selected=panel!.dataset.selectedId;
            if(selected&&[...actor.options].some(o=>o.value===selected))actor.value=selected;
            dueRound.value=panel!.dataset.round??"1";text.focus();};
        cancel.onclick=()=>{form.hidden=true;text.value="";error.textContent="";changed();};
        save.onclick=()=>{
            const description=text.value.trim(),target=actor.value,due=Number(dueRound.value);
            const scheduled=timing.value!=="manual"&&timing.value!=="damage";
            if(!description||!target||(scheduled&&(!Number.isSafeInteger(due)||due<1||due>1000000))){
                error.textContent="Choose a combatant, enter a description and a valid round.";return;
            }
            const id=globalThis.crypto?.randomUUID?.()??Date.now()+"-"+Math.random().toString(36).slice(2);
            if(!createFollowUp({id,combatantId:target,text:description,timing:timing.value as FollowUpTiming,round:scheduled?due:Number(panel!.dataset.round??"1"),damage:[]})){
                error.textContent="The encounter follow-up limit has been reached.";return;
            }
            form.hidden=true;text.value="";error.textContent="";changed();
        };
    }
    panel.hidden=hidden;panel.dataset.selectedId=selectedId??"";panel.dataset.round=String(round);
    const form=panel.querySelector<HTMLElement>("[data-role='follow-up-form']")!;
    const select=form.querySelector<HTMLSelectElement>("[aria-label='Follow-up combatant']")!;
    const signature=JSON.stringify(actors.map(({id,name})=>({id,name})));
    if(select.dataset.signature!==signature){
        const selected=select.value;select.replaceChildren(...actors.map(actor=>new Option(actor.name,actor.id)));
        if(actors.some(actor=>actor.id===selected))select.value=selected;
        select.dataset.signature=signature;
    }
    const actorById=new Map(actors.map(actor=>[actor.id,actor]));
    const queue=readFollowUps().filter(item=>actorById.has(item.combatantId)).map(item=>({
        item,actor:actorById.get(item.combatantId)!,due:followUpDue(item,round,activeOrder,actorById.get(item.combatantId)!.order)
    })).sort((a,b)=>Number(b.due)-Number(a.due));
    const due=queue.filter(row=>row.due),summary=panel.querySelector<HTMLElement>("[data-role='follow-up-summary']")!;
    summary.parentElement!.hidden=queue.length===0&&form.hidden;
    summary.textContent=queue.length? `Follow-ups (${queue.length}; ${due.length} due)`:"Follow-ups";
    const dueText=panel.querySelector<HTMLElement>("[data-role='follow-up-due']")!;
    dueText.textContent=due.length?due.slice(0,2).map(row=>row.actor.name+": "+row.item.text).join(" · ")+(due.length>2?` · +${due.length-2} more`:""):"";
    dueText.hidden=due.length===0;
    const list=panel.querySelector<HTMLElement>("[data-role='follow-up-list']")!;
    const listSignature=JSON.stringify(queue);
    if(list.dataset.signature===listSignature)return;
    list.dataset.signature=listSignature;list.replaceChildren();
    for(const {item,actor,due} of queue){
        const row=document.createElement("div");row.className="bi-follow-up-row";row.dataset.due=String(due);
        const label=document.createElement("strong");label.textContent=actor.name+" · "+(due?"Due: ":"")+item.text;
        const info=document.createElement("small");
        const timing=timingOptions.find(option=>option[0]===item.timing)?.[1]??item.timing;
        info.textContent=timing+(["round","turn-start","turn-end"].includes(item.timing)?` · Round ${item.round}`:"")
            +(item.damage.length?` · Recorded damage: ${item.damage.join(", ")}`:"");
        const resolve=document.createElement("button");resolve.type="button";resolve.className="btn btn-sm";
        resolve.textContent=item.timing==="damage"?"Resolve one":"Complete";resolve.disabled=item.timing==="damage"&&!item.damage.length;
        resolve.setAttribute("aria-label",`Resolve follow-up for ${actor.name}: ${item.text}`);
        resolve.onclick=()=>{resolveFollowUp(item.id);changed();};
        const remove=document.createElement("button");remove.type="button";remove.className="btn btn-sm";remove.textContent="Remove";
        remove.setAttribute("aria-label",`Remove follow-up for ${actor.name}: ${item.text}`);
        remove.onclick=()=>{removeFollowUp(item.id);changed();};
        row.append(label,info,resolve,remove);list.append(row);
    }
    if(!queue.length)list.textContent="No tracked follow-ups.";
}
