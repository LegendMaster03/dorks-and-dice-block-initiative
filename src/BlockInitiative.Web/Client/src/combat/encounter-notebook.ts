/** Encounter-wide DM bookkeeping independent of a particular actor, phase
 * or ruleset. Counters are explicitly adjusted rather than inferring rules. */
export type EncounterCounter = { id: string; name: string; value: number };
export type EncounterNotebook = { phase: string; notes: string; counters: EncounterCounter[] };

let notebook: EncounterNotebook={phase:"",notes:"",counters:[]};
const limit=1000000;
const text=(v:unknown,n:number)=>typeof v==="string"?v.slice(0,n):"";
const safeValue=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&Math.abs(v)<=limit;

export function normalizeEncounterNotebook(raw:unknown):EncounterNotebook{
    const source=raw&&typeof raw==="object"?raw as Partial<EncounterNotebook>:{};
    const seen=new Set<string>();
    const counters=Array.isArray(source.counters)?source.counters.slice(0,24).flatMap(item=>{
        if(!item||typeof item.id!=="string"||!/^[-\w]{1,80}$/.test(item.id)||seen.has(item.id)||
            typeof item.name!=="string"||!item.name.trim()||!safeValue(item.value))return [];
        seen.add(item.id);
        return [{id:item.id,name:item.name.trim().slice(0,100),value:item.value}];
    }):[];
    return {phase:text(source.phase,100),notes:text(source.notes,12000),counters};
}

export function readEncounterNotebook():EncounterNotebook{
    return {...notebook,counters:notebook.counters.map(item=>({...item}))};
}
export function restoreEncounterNotebook(raw:unknown):void { notebook=normalizeEncounterNotebook(raw); }
export function updateEncounterNotebook(field:"phase"|"notes",value:string):void{
    notebook[field]=text(value,field==="phase"?100:12000);
}
export function addEncounterCounter(name:string,value:number):boolean{
    if(!name.trim()||notebook.counters.length>=24||!safeValue(value))return false;
    const id=globalThis.crypto?.randomUUID?.()??Date.now()+"-"+Math.random().toString(36).slice(2);
    notebook.counters.push({id,name:name.trim().slice(0,100),value});return true;
}
export function setEncounterCounter(id:string,value:number):boolean{
    const counter=notebook.counters.find(item=>item.id===id);
    if(!counter||!safeValue(value))return false;
    counter.value=value;return true;
}
export function removeEncounterCounter(id:string):void {notebook.counters=notebook.counters.filter(item=>item.id!==id);}
