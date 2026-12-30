/** A DM's encounter-only decision. HP and conditions do not set it automatically. */
const absent = new Set<string>();
const arrivalRounds = new Map<string,number>();
let participationRound = 1;
export const participationChanged = "block-initiative:participation-change";

export function setParticipationRound(round: number): void {
    if (Number.isSafeInteger(round) && round >= 1) participationRound=round;
}
export function scheduledArrival(id:string):number|null {
    const round=arrivalRounds.get(id);
    return round!==undefined&&round>participationRound?round:null;
}
export function isOutOfCombat(id: string, round=participationRound): boolean {
    return absent.has(id)||(arrivalRounds.get(id)??0)>round;
}
export function setOutOfCombat(id: string, out: boolean): void {
    arrivalRounds.delete(id);
    if (out) absent.add(id); else absent.delete(id);
}
export function joinNextRound(id:string):void {
    absent.delete(id);
    arrivalRounds.set(id,participationRound+1);
}
export function captureOutOfCombat(): string[] { return [...absent].sort(); }
export function captureArrivalRounds():Record<string,number> { return Object.fromEntries(arrivalRounds); }
export function restoreOutOfCombat(ids: readonly string[]): void {
    absent.clear();
    for (const id of ids) absent.add(id);
}
export function restoreArrivalRounds(rounds:Readonly<Record<string,number>>):void {
    arrivalRounds.clear();
    for(const [id,round] of Object.entries(rounds))arrivalRounds.set(id,round);
}
export function pruneOutOfCombat(validIds: ReadonlySet<string>): void {
    for (const id of absent) if (!validIds.has(id)) absent.delete(id);
    for (const id of arrivalRounds.keys()) if (!validIds.has(id)) arrivalRounds.delete(id);
}
export function hasParticipant(block: { memberOrder: readonly string[] }, out: (id:string)=>boolean = isOutOfCombat): boolean {
    return block.memberOrder.some(id => !out(id));
}
export function hasParticipantByNextRound(blocks:readonly {memberOrder:readonly string[]}[],round:number):boolean {
    return blocks.some(block=>hasParticipant(block,id=>isOutOfCombat(id,round+1)));
}
export function normalizeOutOfCombat(value: unknown, ids: Iterable<string>): string[] {
    const allowed = new Set(ids);
    return Array.isArray(value) ? [...new Set(value.filter((id): id is string =>
        typeof id === "string" && allowed.has(id)))].sort() : [];
}
export function normalizeArrivalRounds(value:unknown,ids:Iterable<string>):Record<string,number> {
    const allowed=new Set(ids);
    if(!value||typeof value!=="object"||Array.isArray(value))return {};
    return Object.fromEntries(Object.entries(value).filter(([id,round])=>
        allowed.has(id)&&Number.isSafeInteger(round)&&Number(round)>=1&&Number(round)<=1000000));
}
