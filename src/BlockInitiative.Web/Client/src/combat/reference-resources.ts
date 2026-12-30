/** Encounter-local, DM-controlled counters for authored reference pools.
 * Rolling never consumes a use; resetting/consuming is explicit. */
import type { ReferencePool } from "../roster/monster-reference-content.js";
import { getEncounterCardSlot } from "../encounter-card-renderer.js";

export type ReferenceUseRuntime = { templateId: string; remaining: Record<string,number> };
const states=new Map<string,ReferenceUseRuntime>();

export function readReferenceUses(combatantId:string):ReferenceUseRuntime|null{
    const state=states.get(combatantId);
    return state&&Object.keys(state.remaining).length?{templateId:state.templateId,remaining:{...state.remaining}}:null;
}
export function restoreReferenceUses(combatantId:string,state:ReferenceUseRuntime,root:HTMLElement){
    states.set(combatantId,{templateId:state.templateId,remaining:Object.assign(Object.create(null),state.remaining) as Record<string,number>});
    const card=[...root.querySelectorAll<HTMLElement>(".bi-runner-member[data-combatant-id]")]
        .find(item=>item.dataset.combatantId===combatantId);
    if(card){const panel=getEncounterCardSlot(card,"quick-stats");if(panel)delete panel.dataset.quickStatsSignature;}
}
export function pruneReferenceUses(activeIds:ReadonlySet<string>){
    for(const id of states.keys())if(!activeIds.has(id))states.delete(id);
}

export function renderReferencePools(document:Document,combatantId:string,templateId:string,pools:ReferencePool[]):HTMLElement{
    const panel=document.createElement("section");panel.className="bi-reference-pools";
    const title=document.createElement("strong");title.textContent="Limited uses";panel.append(title);
    let state=states.get(combatantId);
    if(!state||state.templateId!==templateId){
        state={templateId,remaining:Object.create(null) as Record<string,number>};states.set(combatantId,state);
    }
    for(const pool of pools){
        if(!Number.isSafeInteger(pool.maximum)||pool.maximum<0||pool.maximum>1000000)continue;
        const row=document.createElement("div");row.className="bi-reference-pool";
        const label=document.createElement("strong");label.textContent=pool.name;
        const number=document.createElement("output");number.setAttribute("aria-live","polite");
        const decrement=document.createElement("button");decrement.type="button";decrement.className="btn";
        decrement.textContent="−";decrement.setAttribute("aria-label",`Use 1 ${pool.name}`);
        const increment=document.createElement("button");increment.type="button";increment.className="btn";
        increment.textContent="+";increment.setAttribute("aria-label",`Restore 1 ${pool.name}`);
        const reset=document.createElement("button");reset.type="button";reset.className="btn";
        reset.textContent="Reset";reset.setAttribute("aria-label",`Reset ${pool.name}`);
        const recovery=document.createElement("small");recovery.className="bi-muted";recovery.textContent=pool.recovery;
        const current=()=>Math.max(0,Math.min(pool.maximum,state!.remaining[pool.id]??pool.maximum));
        const paint=()=>{const remaining=current();number.textContent=`${remaining} / ${pool.maximum}`;decrement.disabled=remaining===0;increment.disabled=remaining===pool.maximum;reset.disabled=remaining===pool.maximum;};
        const change=(value:number)=>{
            state!.remaining[pool.id]=Math.max(0,Math.min(pool.maximum,value));
            paint();window.dispatchEvent(new CustomEvent("block-initiative:combat-state-change"));
        };
        decrement.onclick=()=>change(current()-1);increment.onclick=()=>change(current()+1);reset.onclick=()=>change(pool.maximum);
        row.append(label,decrement,number,increment,reset,recovery);paint();panel.append(row);
    }
    return panel;
}
