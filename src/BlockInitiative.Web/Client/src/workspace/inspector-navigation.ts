/** Jump to existing inspector sections without cloning controls or losing the
 * encounter view. Buttons are only shown for sections the selected actor has. */
export function updateInspectorNavigation(inspector:HTMLElement):void {
    const nav=inspector.querySelector<HTMLElement>("[data-role='inspector-navigation']");
    if(!nav)return;
    const reference=(pattern:RegExp)=>[...inspector.querySelectorAll<HTMLElement>(".bi-reference-section")]
        .find(section=>pattern.test(section.querySelector("h4")?.textContent??""));
    const target=(selector:string)=>inspector.querySelector<HTMLElement>(selector);
    const sections:Array<[string,HTMLElement|undefined|null]>=[
        ["Overview",target("[data-role='inspector-summary']")],
        ["Actions",target(".bi-reference-heading")??reference(/^(Actions|Attacks|Bonus actions|Reactions|Legendary actions|Lair actions)$/i)],
        ["Spells",reference(/spellcasting|spells/i)],
        ["Uses",target(".bi-reference-pools")??target("[data-card-state='legendary']")],
        ["Traits",reference(/traits|abilities/i)],
        ["Behaviours",reference(/behaviou?rs|phases/i)],
        ["Stats",target(".bi-quick-abilities")??target(".bi-native-saves")??target(".bi-quick-defenses")],
        ["Chaos",target("[data-card-state='kaiju']")],
        ["Components",target("[data-card-state='procedure']")]
    ];
    const available=sections.filter((row):row is [string,HTMLElement]=>!!row[1]);
    nav.hidden=available.length<2;
    const signature=available.map(([label])=>label).join("|");
    if(nav.dataset.signature!==signature){
        nav.dataset.signature=signature;nav.replaceChildren(...available.map(([label])=>{
            const button=document.createElement("button");button.type="button";button.className="btn btn-sm btn-outline-secondary";
            button.textContent=label;button.setAttribute("aria-label","Jump to "+label);
            return button;
        }));
    }
    available.forEach(([label,element],index)=>{
        const button=nav.children[index] as HTMLButtonElement;
        button.onclick=()=>{
            // Expand the statblock if the DM previously collapsed it.
            for(let parent=element.parentElement;parent&&parent!==inspector;parent=parent.parentElement)
                if(parent instanceof HTMLDetailsElement)parent.open=true;
            element.tabIndex=-1;element.focus({preventScroll:true});
            const toolbar=inspector.querySelector<HTMLElement>(".bi-inspector-toolbar");
            if(inspector.scrollHeight>inspector.clientHeight&&getComputedStyle(inspector).overflowY==="auto"){
                const offset=element.getBoundingClientRect().top-inspector.getBoundingClientRect().top+
                    inspector.scrollTop-(toolbar?.offsetHeight??0)-8;
                inspector.scrollTo({top:Math.max(0,offset)});
            }else element.scrollIntoView({block:"start"});
        };
    });
}
