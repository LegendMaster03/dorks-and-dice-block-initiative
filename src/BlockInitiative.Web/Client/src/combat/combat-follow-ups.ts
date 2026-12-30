/** Encounter-local reminders for DM rulings, not a rules engine. A reminder
 * remains pending until the DM explicitly resolves it. Damage watchers keep
 * individual recorded hits so repeated checks are not silently collapsed. */
export type FollowUpTiming = "manual" | "round" | "turn-start" | "turn-end" | "damage";
export type CombatFollowUp = {
    id: string; combatantId: string; text: string; timing: FollowUpTiming;
    round: number; damage: number[];
};
const followUps = new Map<string, CombatFollowUp>();
const timings = new Set<FollowUpTiming>(["manual","round","turn-start","turn-end","damage"]);
export function readFollowUps(): CombatFollowUp[] {
    return [...followUps.values()].map(item=>({...item,damage:[...item.damage]}));
}
export function createFollowUp(item:CombatFollowUp):boolean {
    if(followUps.size>=100||followUps.has(item.id))return false;
    followUps.set(item.id,{...item,damage:[]});return true;
}
export function removeFollowUp(id:string):void { followUps.delete(id); }
export function resolveFollowUp(id:string):void {
    const item=followUps.get(id);if(!item)return;
    if(item.timing==="damage"){item.damage.shift();return;}
    followUps.delete(id);
}
export function recordFollowUpDamage(combatantId:string,amount:number):boolean {
    if(!Number.isSafeInteger(amount)||amount<=0)return false;
    let changed=false;
    for(const item of followUps.values())if(item.combatantId===combatantId&&item.timing==="damage"&&item.damage.length<100){
        item.damage.push(amount);changed=true;
    }
    return changed;
}
export function pruneFollowUps(ids:ReadonlySet<string>):void {
    for(const [key,item] of followUps)if(!ids.has(item.combatantId))followUps.delete(key);
}
export function normalizeFollowUps(raw:unknown,ids:Iterable<string>):CombatFollowUp[] {
    if(!Array.isArray(raw))return [];
    const allowed=new Set(ids),seen=new Set<string>();
    return raw.slice(0,100).flatMap(row=>{
        if(!row||typeof row!=="object"||typeof row.id!=="string"||!/^[-\w]{1,80}$/.test(row.id)||seen.has(row.id)
            ||!allowed.has(row.combatantId)||typeof row.text!=="string"||!row.text.trim()||
            !timings.has(row.timing)||!Number.isSafeInteger(row.round)||row.round<1||row.round>1000000)return [];
        seen.add(row.id);
        return [{id:row.id,combatantId:row.combatantId,text:row.text.trim().slice(0,500),timing:row.timing,round:row.round,
            damage:Array.isArray(row.damage)?row.damage.filter((n:unknown)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0).slice(0,100):[]}];
    });
}
export function restoreFollowUps(items:readonly CombatFollowUp[]):void {
    followUps.clear();
    for(const item of items)followUps.set(item.id,{...item,damage:[...item.damage]});
}
export function followUpDue(item:CombatFollowUp,round:number,activeOrder:number,actorOrder:number):boolean {
    if(item.timing==="manual")return false;
    if(item.timing==="damage")return item.damage.length>0;
    if(item.timing==="round")return round>=item.round;
    // The turn-end reminder is shown throughout the turn, not after it is too
    // late to resolve. Passed turns remain due until the DM acknowledges them.
    return round>item.round||(round===item.round&&actorOrder>=0&&activeOrder>=actorOrder);
}
