/** Inline rule lookup for the selected creature. This reads the authorized
 * catalog through the same gateway; it does not calculate new mechanics. */
import { getRulesCoreJson, isStatblockSourceId, searchRulesCoreEntity } from "./client.js";
import { displayRuleId, readableReferenceText, rollsIn, type ReferenceRoll, type ReferenceLink } from "../../roster/monster-reference-content.js";

type Detail={rulesetId:string;rule:{id:string;name:string;kind:string;definition:Record<string,unknown>}};
export type InlineReferenceLine = { text: string; rolls: ReferenceRoll[] };
const detailCache=new Map<string,Promise<InlineReferenceLine[]>>();
const record=(x:unknown):Record<string,unknown>|null=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const hiddenKeys=new Set(["id","name","kind","source","sourceReference","srdReferences","catalogReferences","_meta","status","images","lore","soundClip","hasToken","officialTextLayout"]);

function referenceLines(value:unknown, prefix="", depth=0):InlineReferenceLine[]{
    if(depth>5||value===null||value===undefined)return [];
    if(typeof value==="string"||typeof value==="number"||typeof value==="boolean")
        return [{text:prefix+readableReferenceText(String(value)),rolls:rollsIn(String(value))}];
    if(Array.isArray(value))return value.flatMap(v=>referenceLines(v,prefix,depth+1));
    const obj=record(value);if(!obj)return [];
    const lines:InlineReferenceLine[]=[];
    if(typeof obj.name==="string")lines.push({text:prefix+readableReferenceText(obj.name),rolls:rollsIn(obj.name)});
    for(const [key,child] of Object.entries(obj)){
        if(hiddenKeys.has(key)||key==="header"&&("entries" in obj||"description" in obj))continue;
        const label=key==="entries"||key==="description"||key==="entry"?"":displayRuleId(key.replace(/([a-z])([A-Z])/g,"$1 $2"))+": ";
        lines.push(...referenceLines(child,prefix+label,depth+1));
    }
    return lines;
}

/** The SRD structured spell fields are authoritative where available.
 * Avoid rendering metadata and the duplicate PDF extraction as rules text. */
export function projectInlineReference(body:Record<string,unknown>, category:string):InlineReferenceLine[]{
    if(category!=="spell"||!Array.isArray(body.entries)){
        const projected=referenceLines(body);
        return projected.length?projected:referenceLines(body.officialTextLayout);
    }
    const out:InlineReferenceLine[]=[];
    const line=(label:string,value:string)=>{if(value)out.push({text:label+": "+readableReferenceText(value),rolls:[]});};
    const unit=(n:unknown,u:unknown)=>[n,u].filter(v=>v!==undefined&&v!==null).map(String).join(" ");
    if(typeof body.level==="number")line("Level",body.level===0?"Cantrip":String(body.level));
    if(typeof body.school==="string")line("School",({A:"Abjuration",C:"Conjuration",D:"Divination",E:"Enchantment",V:"Evocation",I:"Illusion",N:"Necromancy",T:"Transmutation"} as Record<string,string>)[body.school]??body.school);
    if(Array.isArray(body.time))line("Casting time",body.time.map(value=>{
        const t=record(value);return t?[unit(t.number,t.unit),typeof t.condition==="string"?t.condition:""].filter(Boolean).join("; "):String(value);
    }).join(" or "));
    const range=record(body.range),distance=record(range?.distance);
    if(distance)line("Range", [unit(distance.amount,distance.type),range?.type!=="point"?range?.type:""].filter(Boolean).join(" "));
    const components=record(body.components);
    if(components){
        const m=components.m;
        const material=typeof m==="string"?m:record(m)?.text;
        line("Components",[components.v?"V":"",components.s?"S":"",m?"M"+(material?" ("+material+")":""):""].filter(Boolean).join(", "));
        if(record(m)?.cost!==undefined)line("Material cost",String(record(m)?.cost)+" cp");
        if(record(m)?.consume)line("Material consumption",String(record(m)?.consume));
    }
    if(Array.isArray(body.duration))line("Duration",body.duration.map(value=>{
        const d=record(value);if(!d)return String(value);
        const duration=record(d.duration);
        return [d.concentration?"Concentration, up to":"",duration?unit(duration.amount,duration.type):d.type,
            Array.isArray(d.ends)?d.ends.join(" or "):""].filter(Boolean).join(" ");
    }).join(" or "));
    out.push(...referenceLines(body.entries));
    if(body.entriesHigherLevel)out.push(...referenceLines(body.entriesHigherLevel));
    const alreadyRendered=new Set(["level","time","range","components","duration","entries","entriesHigherLevel","header",
        "school","damageInflict","savingThrow","spellAttack","miscTags","areaTags","scalingLevelDice"]);
    for(const [key,value] of Object.entries(body))
        if(!hiddenKeys.has(key)&&!alreadyRendered.has(key))out.push(...referenceLines(value,displayRuleId(key.replace(/([a-z])([A-Z])/g,"$1 $2"))+": "));
    return out;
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
        const lines=projectInlineReference(body,link.category);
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
