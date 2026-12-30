/**
 * Small Rules Core adapter for searchable conditions and leveled conditions.
 * Search result identity stays in the shared native consumer contract.
 */

import { getRulesCoreJson, isStatblockSourceId, nativeRulesetId, searchRulesCoreEntity, type StatblockSourceId } from "./client.js";
import type { RulesCoreSearchMatch } from "./client.js";
import { readableReferenceText } from "../../roster/monster-reference-content.js";

export type ConditionSearchMatch = RulesCoreSearchMatch;

export async function searchRulesCoreConditions(
    query: string,
    limit = 10,
    rulesetId: StatblockSourceId = nativeRulesetId
): Promise<ConditionSearchMatch[]> {
    return searchRulesCoreEntity(["condition", "leveled-condition"], query, limit, rulesetId);
}


/** Fetch the authored condition reference; no local rules adjudication. */
export async function loadConditionReference(rulesetId:string, ruleId:string):Promise<string[]>{
    if(!isStatblockSourceId(rulesetId)||!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(ruleId))
        throw new Error("Invalid condition reference.");
    type Response={rulesetId:string;rule:{id:string;kind:string;definition:Record<string,unknown>}};
    const result=await getRulesCoreJson<Response>(`/api/consumer/v1/rulesets/${rulesetId}/rules/${ruleId}`,"Rules Core condition");
    if(result.rulesetId!==rulesetId||result.rule?.id!==ruleId||!["condition","leveled-condition"].includes(result.rule.kind))
        throw new Error("Rules Core returned a mismatched condition.");
    const record=(x:unknown):Record<string,unknown>|null=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
    const raw=result.rule.definition;
    const body=record(raw.definition)??raw;
    // SRD entries commonly nest their bullet points in list objects; native
    // conditions may instead include a description and level/rank objects.
    const lines=(value:unknown,depth=0):string[]=>{
        if(depth>8)return [];
        if(typeof value==="string")return [readableReferenceText(value)];
        if(Array.isArray(value))return value.flatMap(item=>lines(item,depth+1));
        const item=record(value);if(!item)return [];
        const children=["description","entry","entries","items","levels","ranks"].flatMap(key=>lines(item[key],depth+1));
        const heading=item.name??item.level;
        if((typeof heading==="string"||typeof heading==="number")&&children.length)
            children[0]=`${heading}: ${children[0]}`;
        return children;
    };
    return lines(body);
}
