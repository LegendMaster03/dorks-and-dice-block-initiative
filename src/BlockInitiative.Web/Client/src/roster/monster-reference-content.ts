/** Display-only combat reference projected from a selected catalog record.
 * Dice are offered only for explicit, bounded source expressions. */
export type ReferenceRoll = {
    label: string;
    modifier: number;
    dice?: { count: number; faces: number };
};
export type ReferenceLink = { name:string; ruleId?:string; category:string; rulesetId:string };
export type ReferenceEntry = {
    name: string;
    text: string;
    rolls?: ReferenceRoll[];
    links?: ReferenceLink[];
};
export type ReferencePool = {id:string;name:string;maximum:number;recovery:string;
    spends?: {label:string;cost:number;limitedPoolId?:string}[]};
export type ReferenceSection = {
    title: string;
    entries: ReferenceEntry[];
};

export function displayRuleId(id: string): string {
    return id.replace(/^(?:skill|competency|sense|size|damage-type|condition|spell|creature-type)\./, "")
        .replace(/[-_.]+/g, " ").replace(/\b\w/g, ch => ch.toUpperCase());
}
export function signedModifier(value: number): string {
    return value >= 0 ? `+${value}` : String(value);
}

function record(value: unknown): Record<string, unknown> | undefined {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? value as Record<string, unknown> : undefined;
}
export function explicitFormula(raw: string): ReferenceRoll | null {
    const match = /^\s*(\d{1,3})d(\d{1,4})(?:\s*([+-])\s*(\d{1,5}))?\s*$/i.exec(raw);
    if (!match) return null;
    const count = Number(match[1]), faces = Number(match[2]);
    const modifier = Number(match[4] ?? 0) * (match[3] === "-" ? -1 : 1);
    if (count < 1 || count > 100 || faces < 2 || faces > 1000 || Math.abs(modifier) > 10000) return null;
    return {label:`${count}d${faces}${modifier ? signedModifier(modifier) : ""}`, modifier, dice:{count, faces}};
}

/** Strip catalog markup into plain visible rules text. Never interpret it as HTML. */
export function readableReferenceText(value: string): string {
    return value.replace(/\{@([\w]+)\s*([^{}]*)\}/g, (_match, tag: string, data: string) => {
        const [primary = "", , display] = data.split("|");
        switch (tag.toLowerCase()) {
        case "hit": return /^[+-]?\d+$/.test(primary) ? signedModifier(Number(primary)) : primary;
        case "dc": return `DC ${primary}`;
        case "h": return "Hit: ";
        case "recharge": return primary ? `(Recharge ${primary}–6)` : "(Recharge 6)";
        case "atk": case "atkr": return primary === "m" || primary === "mw" ? "Melee attack:" :
            primary === "r" || primary === "rw" ? "Ranged attack:" : primary === "m,r" || primary === "mw,rw" ? "Melee or ranged attack:" : "Attack:";
        case "actsave": return `${({str:"Strength",dex:"Dexterity",con:"Constitution",int:"Intelligence",wis:"Wisdom",cha:"Charisma"} as Record<string,string>)[primary] ?? primary} saving throw:`;
        case "actsavefail": return "Failure:";
        case "actsavesuccess": return "Success:";
        default: return display || primary;
        }
    }).replace(/\s+/g, " ").trim();
}

function textLines(value: unknown): string[] {
    if (typeof value === "string") return [value];
    if (typeof value === "number") return [String(value)];
    if (Array.isArray(value)) return value.flatMap(textLines);
    const object = record(value);
    if (!object) return [];
    const children = ["entries","entry","items","rows","headerEntries","footerEntries"]
        .flatMap(key => textLines(object[key]));
    if (typeof object.name === "string" && children.length) children[0] = `${object.name}: ${children[0]}`;
    return children;
}
export function rollsIn(raw: string): ReferenceRoll[] {
    const rolls = new Map<string, ReferenceRoll>();
    for (const match of raw.matchAll(/\{@(hit|damage|dice)\s+([^{}|]+)(?:\|[^{}]*)?\}/gi)) {
        if (match[1].toLowerCase() === "hit" && /^[+-]?\d+$/.test(match[2])) {
            const modifier = Number(match[2]);
            if (Number.isInteger(modifier) && Math.abs(modifier) <= 10000)
                rolls.set("check:"+modifier,{label:signedModifier(modifier)+" to hit",modifier});
        } else {
            const roll = explicitFormula(match[2]);
            if (roll) rolls.set("dice:"+roll.label,roll);
        }
    }
    return [...rolls.values()];
}

function spellLinks(raw:string,rulesetId:string):ReferenceLink[]{
    const links=new Map<string,ReferenceLink>();
    for(const match of raw.matchAll(/\{@spell\s+([^{}|]+)(?:\|([^{}|]+))?(?:\|[^{}]*)?\}/gi)){
        const source=match[2]?.toUpperCase()==="SRD52"?"dnd-5-5e":match[2]?.toUpperCase()==="SRD"?"dnd-5e":rulesetId;
        const name=match[1];
        links.set(source+":"+name.toLowerCase(),{name,category:"spell",rulesetId:source});
    }
    return [...links.values()];
}

export function importedReferenceSections(document: Record<string, unknown>, rulesetId="dnd-5-5e"): ReferenceSection[] {
    const sections: ReferenceSection[] = [];
    const groups: [string,string][] = [
        ["action","Actions"],["bonus","Bonus actions"],["reaction","Reactions"],
        ["trait","Traits"],["legendary","Legendary actions"],["mythic","Mythic actions"],
        ["lairActions","Lair actions"],["regionalEffects","Regional effects"]
    ];
    for (const [key,title] of groups) {
        const rows = document[key];
        if (!Array.isArray(rows)) continue;
        const entries = rows.flatMap(row => {
            const item=record(row);
            if (!item) return typeof row==="string" ? [{name:"",text:readableReferenceText(row),rolls:rollsIn(row)}] : [];
            const raw=textLines(item.entries ?? item.entry).join("\n");
            const name=typeof item.name==="string" ? readableReferenceText(item.name) : "";
            const rolls=rollsIn(raw);
            // A catalog recharge tag explicitly describes a d6 recharge roll.
            if(typeof item.name==="string" && /\{@recharge(?:\s+[2-6])?\}/i.test(item.name))
                rolls.unshift({label:"Recharge d6",modifier:0,dice:{count:1,faces:6}});
            return raw || name ? [{name,text:readableReferenceText(raw),rolls,links:spellLinks(raw,rulesetId)}] : [];
        });
        if (entries.length) sections.push({title,entries});
    }
    if (Array.isArray(document.spellcasting)) {
        const spells = document.spellcasting.flatMap(row => {
            const item=record(row); if(!item)return [];
            const text = [...textLines(item.headerEntries)];
            for (const [key,title] of [["will","At will"],["constant","Constant"],["daily","Daily"],["rest","Per rest"],["weekly","Weekly"],["spells","Spell levels"]]) {
                const list=item[key];
                if(Array.isArray(list)) text.push(`${title}: ${textLines(list).join(", ")}`);
                else if(record(list)) for(const [frequency,entries] of Object.entries(record(list)!)){
                    const spellList=Array.isArray(entries)?textLines(entries):textLines(record(entries)?.spells);
                    if(spellList.length) text.push(`${title} ${frequency.replace(/e$/," each")}: ${spellList.join(", ")}`);
                    const slots=record(entries)?.slots;
                    if(typeof slots==="number") text.push(`${frequency}: ${slots} slots`);
                }
            }
            text.push(...textLines(item.footerEntries));
            const raw=text.join("\n");
            return [{name:typeof item.name==="string"?readableReferenceText(item.name):"Spellcasting",text:readableReferenceText(raw),rolls:rollsIn(raw),links:spellLinks(raw,rulesetId)}];
        });
        if(spells.length)sections.push({title:"Spellcasting",entries:spells});
    }
    const summary: ReferenceEntry[] = [];
    if (typeof document.legendaryActionsLair === "number") {
        summary.push({name:"Legendary actions in lair",text:String(document.legendaryActionsLair)+" uses instead of the normal maximum. Set the encounter-specific maximum when fighting in its lair."});
    }
    if (Array.isArray(document.ac)) {
        for (const value of document.ac) {
            const alternate = record(value);
            if (alternate && typeof alternate.ac === "number" && typeof alternate.condition === "string")
                summary.push({name:"Conditional AC", text:readableReferenceText(String(alternate.ac)+" "+alternate.condition)});
        }
    }
    for(const [key,label] of [["senses","Senses"],["languages","Languages"],["size","Size"],["type","Creature type"],["alignment","Alignment"],["passive","Passive perception"],["cr","Challenge rating"],["pb","Proficiency bonus"]]){
        const raw=document[key];
        const labels:Record<string,string>={T:"Tiny",S:"Small",M:"Medium",L:"Large",H:"Huge",G:"Gargantuan"};
        const value=key==="size"&&Array.isArray(raw)?raw.map(v=>labels[String(v)]??String(v)).join(", "):
            key==="type"&&record(raw)?[record(raw)?.type,...textLines(record(raw)?.tags)].filter(Boolean).join(", "):
            key==="cr"&&record(raw)?String(record(raw)?.cr??""):key==="alignment"&&Array.isArray(raw)&&raw.every(v=>typeof v==="string")?
            raw.map(v=>({L:"Lawful",N:"Neutral",C:"Chaotic",G:"Good",E:"Evil",U:"Unaligned",A:"Any alignment"} as Record<string,string>)[String(v)]??String(v)).join(" "):
            textLines(raw).join(", ");
        if(value)summary.push({name:label,text:readableReferenceText(value)});
    }
    if(summary.length)sections.unshift({title:"Creature reference",entries:summary});
    const skill=record(document.skill);
    if(skill){
        const entries=Object.entries(skill).flatMap(([id,value])=>{
            const mod=typeof value==="number"?value:typeof value==="string"&&/^[+-]?\d+$/.test(value)?Number(value):null;
            return mod!==null && Number.isInteger(mod) && Math.abs(mod)<=10000 ? [{name:displayRuleId(id),text:"",rolls:[{label:signedModifier(mod),modifier:mod}]}] : [];
        });
        if(entries.length)sections.push({title:"Skills",entries});
    }
    return sections;
}

/** Preserve explicit imported spellcasting allowances. Do not infer slots
 * from a creature's level or automatically spend them when testing a roll. */
export function importedReferencePools(document:Record<string,unknown>):ReferencePool[]{
    const pools:ReferencePool[]=[];
    const add=(id:string,name:string,maximum:unknown,recovery:string)=>{
        if(typeof maximum==="number"&&Number.isSafeInteger(maximum)&&maximum>0&&maximum<=1000)
            pools.push({id,name,maximum,recovery});
    };
    // Explicit action allowances in imported titles, e.g. Roar (3/Day).
    for(const key of ["action","trait","bonus","reaction"]){
        if(!Array.isArray(document[key]))continue;
        (document[key] as unknown[]).forEach((raw,index)=>{
            const name=record(raw)?.name;
            if(typeof name!=="string")return;
            const limited=/\((\d{1,3})\s*\/\s*(day|short rest|long rest|rest)\)$/i.exec(name);
            if(limited)add(`import-${key}-${index}`,name.slice(0,limited.index).trim(),Number(limited[1]),limited[2]);
        });
    }
    const release=record(document.source)?.release;
    // The promoted SRD structured format omits the ordinary three-use
    // allowance. Non-SRD/custom records must supply an explicit maximum.
    const srd=release==="srd-5.1"||release==="srd-5.2.1";
    const legendary=Array.isArray(document.legendary)?document.legendary:[];
    const maximum=document.legendaryActions??(srd&&legendary.length?3:null);
    add("legendary-actions","Legendary actions",maximum,srd?"Regain at the start of the creature's turn":"As specified by legendary action rules");
    const legendaryPool=pools.find(pool=>pool.id==="legendary-actions");
    if(legendaryPool&&srd){
        legendaryPool.spends=legendary.flatMap(raw=>{
            const name=record(raw)?.name;
            if(typeof name!=="string")return [];
            const costMatch=/\(Costs? (\d+) (?:Actions?|Uses?)\)/i.exec(name);
            const cost=costMatch?Number(costMatch[1]):1;
            return Number.isSafeInteger(cost)&&cost>0&&cost<=legendaryPool.maximum?
                [{label:readableReferenceText(name)+(costMatch?"":" (1 action)"),cost}]:[];
        });
    }
    if(Array.isArray(document.spellcasting))document.spellcasting.forEach((raw,index)=>{
        const row=record(raw);if(!row)return;
        const caster=typeof row.name==="string"?readableReferenceText(row.name):"Spellcasting";
        const prefix=document.spellcasting instanceof Array&&document.spellcasting.length>1?caster+" · ":"";
        for(const [level,rawLevel] of Object.entries(record(row.spells)??{})){
            const slot=record(rawLevel);if(!slot)continue;
            add(`spellcasting-${index}-slot-${level}`,`${prefix}Level ${level} spell slots`,slot.slots,"As specified by spellcasting");
        }
        for(const [key,recovery] of [["daily","Daily"],["rest","Rest"],["weekly","Weekly"]]){
            for(const [frequency,items] of Object.entries(record(row[key])??{})){
                if(!/^\d{1,3}e?$/.test(frequency))continue;
                const maximum=Number.parseInt(frequency,10);
                const spells=textLines(items).map(readableReferenceText);
                if(!spells.length)continue;
                if(frequency.endsWith("e")) spells.forEach((spell,i)=>add(`spellcasting-${index}-${key}-${frequency}-${i}`,prefix+spell,maximum,recovery));
                else add(`spellcasting-${index}-${key}-${frequency}`,prefix+spells.join(", "),maximum,recovery);
            }
        }
    });
    return pools;
}
