/** Inline rule lookup for the selected creature. This reads the authorized
 * catalog through the same gateway; it does not calculate new mechanics. */
import { getRulesCoreJson, isStatblockSourceId, searchRulesCoreEntity } from "./client.js";
import { displayRuleId, readableReferenceText, rollsIn, type ReferenceRoll, type ReferenceLink } from "../../roster/monster-reference-content.js";

type Detail={rulesetId:string;rule:{id:string;name:string;kind:string;definition:Record<string,unknown>}};
export type InlineReferenceLine = { text: string; rolls: ReferenceRoll[] };
const detailCache=new Map<string,Promise<InlineReferenceLine[]>>();
const record=(x:unknown):Record<string,unknown>|null=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const hiddenKeys=new Set(["id","name","kind","sourceReference","srdReferences","catalogReferences","_meta","status","images","lore","soundClip","hasToken"]);

function referenceLines(value:unknown, prefix="", depth=0):InlineReferenceLine[]{
    if(depth>5||value===null||value===undefined)return [];
    if(typeof value==="string"||typeof value==="number"||typeof value==="boolean")
        return [{text:prefix+readableReferenceText(String(value)),rolls:rollsIn(String(value))}];
    if(Array.isArray(value))return value.flatMap(v=>referenceLines(v,prefix,depth+1));
    const obj=record(value);if(!obj)return [];
    const lines:InlineReferenceLine[]=[];
    if(typeof obj.name==="string")lines.push({text:prefix+readableReferenceText(obj.name),rolls:rollsIn(obj.name)});
    for(const [key,child] of Object.entries(obj)){
        if(hiddenKeys.has(key))continue;
        const label=key==="entries"||key==="description"||key==="entry"?"":displayRuleId(key.replace(/([a-z])([A-Z])/g,"$1 $2"))+": ";
        lines.push(...referenceLines(child,prefix+label,depth+1));
    }
    return lines;
}

async function fetchDetail(rulesetId:string, ruleId:string):Promise<Detail["rule"]>{
    if(!isStatblockSourceId(rulesetId)||!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(ruleId))throw new Error("Invalid rules reference.");
    const response=await getRulesCoreJson<Detail>(`/api/consumer/v1/rulesets/${rulesetId}/rules/${ruleId}`,"Rules Core reference");
    if(response.rulesetId!==rulesetId||response.rule?.id!==ruleId||!record(response.rule.definition))throw new Error("Mismatched rules reference.");
    return response.rule;
}

/** A linked item may have a separate canonical equipment type. Include that
 * profile in the same inline reference rather than giving the DM another tab. */
export function loadInlineReference(link:ReferenceLink):Promise<InlineReferenceLine[]>{
    const key=`${link.rulesetId}:${link.ruleId??link.name.toLowerCase()}:${link.category}`;
    const cached=detailCache.get(key);if(cached)return cached;
    const result=(async()=>{
        if(!isStatblockSourceId(link.rulesetId))throw new Error("Unknown rules source.");
        let ruleId=link.ruleId;
        if(!ruleId){
            const matches=await searchRulesCoreEntity([link.category],link.name,20,link.rulesetId);
            const exact=matches.filter(match=>match.displayName.toLowerCase()===link.name.toLowerCase());
            if(exact.length!==1)throw new Error("No unique rule reference is available from the selected source.");
            ruleId=exact[0].ruleId;
        }
        const rule=await fetchDetail(link.rulesetId,ruleId);
        const root=rule.definition;
        const body=record(root.definition)??root;
        const lines=referenceLines(body);
        const equipment=body.equipmentTypeId??root.equipmentTypeId;
        if(typeof equipment==="string"){
            const profile=await fetchDetail(link.rulesetId,equipment);
            lines.push({text:"Equipment profile",rolls:[]},...referenceLines(record(profile.definition.definition)??profile.definition));
        }
        return lines;
    })();
    detailCache.set(key,result);
    result.catch(()=>detailCache.delete(key));
    return result;
}
