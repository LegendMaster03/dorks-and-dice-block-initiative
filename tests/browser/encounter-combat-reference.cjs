const {createRequire}=require("node:module");
const path=require("node:path");
const assert=require("node:assert/strict");
const {chromium}=createRequire(path.resolve(__dirname,"../../src/BlockInitiative.Web/Client/package.json"))("playwright");
const base=process.env.BLOCK_INITIATIVE_TEST_URL||"http://127.0.0.1:5198/";
assert.ok(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname));

(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 page.setDefaultTimeout(10000);
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 const fingerprint="a".repeat(64),rulesetId="first-party-001",nativeId="monster.dragon-red",legacyId="monster.ancient-red-dragon";
 const presets=[["hatchling","Hatchling",1],["wyrmling","Wyrmling",3],["young","Young",5],["adult","Adult",10],["veteran","Veteran",18]].map(([id,name,totalLevel])=>({id,name,totalLevel}));
 const matches=presets.map(p=>({ruleId:nativeId,name:p.name+" Red Dragon",referenceKind:"native-preset",presetId:p.id,level:p.totalLevel}));
 matches.push({ruleId:legacyId,name:"Ancient Red Dragon",referenceKind:"legacy-reference",presetId:null,level:null});
 const numeric=Object.fromEntries(Object.entries({"hit-points.maximum":95,initiative:3,"ac.base":9,"ac.normal":19,"ac.touch":12,"ac.flat-footed":16,"ac.touch-flat-footed":9,"ability.strength.score":24,"ability.strength.modifier":7,"ability.dexterity.score":16,"ability.dexterity.modifier":3,"save.fortitude":9,"save.reflex":7,"save.will":5,"movement.walk":40,"movement.fly":80,"skill.perception.total":8,"combat.base-attack-bonus":10}).map(([key,value])=>[key,{status:"resolved",value}]));
 const projection={status:"partial",creatureLevel:10,values:numeric,sizeId:"size.large",creatureTypeId:"creature-type.dragon",
  senses:{"sense.darkvision":120},damageDefenses:[{id:"fire",damageTypeId:"fire",kind:"immunity"}],
  resources:[{id:"dragon-breath",maximum:1,recovery:"encounter"}],
  naturalAttackAccuracy:[{profileId:"claw",modifier:17}],
  naturalAttackProfiles:[{profileId:"claw",reachFeet:10,damageDice:[{count:2,faces:6,staticModifier:7,damageTypeId:"slashing"}]}],
  referenceTraits:[{name:"Dread Display",description:"Once per encounter, frighten eligible enemies using one Action."},{name:"Rending Assault",description:"Make two individual Claw attacks."}],
  levelAbilities:[{id:"fire-breath",shape:"cone",lengthFeet:30,saveId:"reflex",saveDc:16,usageGroupId:"dragon-breath",usesPerEncounter:1,damageTypeId:"fire",damageDice:4,damageDieFaces:6}]};
 const old={ac:[22],hp:{average:507},str:30,dex:10,con:29,int:18,wis:15,cha:27,save:{dex:"+7",wis:"+9"},
  speed:{walk:40,fly:80},cr:{cr:"24"},immune:["fire"],senses:["Blindsight 60 ft."],
  action:[{name:"Rend",entries:["{@atkr m} {@hit 17}, reach 15 ft. {@h}19 ({@damage 2d8 + 10}) slashing damage."]}],
  trait:[{name:"Legendary Resistance",entries:["Choose to succeed on a failed save."]}],
  legendary:[{name:"Pounce",entries:["Move and make one Rend attack."]}],
  spellcasting:[{name:"Spellcasting",headerEntries:["Spell save {@dc 23}."],will:["{@spell Command|SRD52}"],daily:{"1e":["{@spell Fireball|SRD52}"]}}]};
 await page.route(base,route=>route.fulfill({contentType:"text/html",body:'<!doctype html><html><head><style>html{--bs-body-bg:#fff;--bs-body-color:#222}html[data-bs-theme="dark"]{--bs-body-bg:#24272a;--bs-body-color:#eee}body{background:var(--bs-body-bg);color:var(--bs-body-color)}</style></head><body><main id="tool-root" data-tool-context-url="/mock-context"></main><script type="module" src="/app.js"></script></body></html>'}));
 await page.route("**/mock-context",route=>route.fulfill({json:{toolSlug:"block-initiative",siteMode:"dorks-and-dice",apiBaseUrl:"/mock",user:null}}));
 await page.route("**/mock/upstream/api/**",route=>route.continue({url:route.request().url().replace("/mock/upstream","")}));
 const fiveId="monster.test-mage";
 const five={id:fiveId,kind:"monster",name:"Test Mage",ac:[12],hp:{average:38},str:9,dex:14,con:12,int:17,wis:13,cha:11,
  save:{int:"+6",wis:"+4"},skill:{arcana:"+6"},speed:{walk:30},cr:"3",size:["M"],type:"humanoid",
  action:[{name:"Arcane Bolt",entries:["{@atk rs} {@hit 6} to hit, range 60 ft. {@h}9 ({@damage 2d6 + 2}) force damage."]},
  {name:"Shock Wave {@recharge 5}",entries:["{@dc 14} Constitution saving throw; on a failure, {@damage 3d6} thunder damage."]}],
  reaction:[{name:"Parry",entries:["Add 2 to AC against one attack."]}],
  spellcasting:[{name:"Spellcasting",headerEntries:["Spell save {@dc 14}."],spells:{"1":{slots:4,spells:["{@spell Command|SRD}"]},"2":{slots:2,spells:["{@spell Misty Step|SRD}"]}}}]};
 const requests=[];
 await page.route("**/tool-host/registrations/rules-core/api/upstream/**",route=>{
   const url=new URL(route.request().url());const p=url.pathname,q=url.searchParams;requests.push(url.href);
   let data;
   if(p.endsWith("/rulesets"))data={rulesets:[{id:rulesetId,capabilities:{read:true,combatantTypes:["standard","advanced","swarm"],combatantSearchContractVersion:1,npcReferenceContractVersion:1}},{id:"dnd-5-5e",capabilities:{read:true}},{id:"dnd-5e",capabilities:{read:true}}]};
   else if(p.includes("/dnd-5e/")&&p.endsWith("/rules")&&q.get("category")==="monster")data={rulesetId:"dnd-5e",fingerprint,rules:[{id:fiveId,kind:"monster",name:"Test Mage"}]};
   else if(p.includes("/dnd-5e/")&&p.endsWith("/rules")&&q.get("category")==="condition")data={rulesetId:"dnd-5e",fingerprint,rules:[{id:"condition.prone",kind:"condition",name:"Prone"}]};
   else if(p.includes("/dnd-5e/")&&p.endsWith("/rules")&&q.get("category")==="leveled-condition")data={rulesetId:"dnd-5e",fingerprint,rules:[]};
   else if(p.includes("/dnd-5e/")&&p.endsWith("/rules/condition.prone"))data={rulesetId:"dnd-5e",fingerprint,rule:{id:"condition.prone",kind:"condition",definition:{entries:[{type:"list",items:["A prone creature can crawl or stand up."]}]}}};
   else if(p.includes("/dnd-5e/")&&p.endsWith("/rules")&&q.get("category")==="spell")data={rulesetId:"dnd-5e",fingerprint,rules:[{id:"spell.command",kind:"spell",name:"Command"}]};
   else if(p.includes("/dnd-5e/")&&p.endsWith("/rules/spell.command"))data={rulesetId:"dnd-5e",fingerprint,rule:{id:"spell.command",kind:"spell",definition:{entries:["The target must make a Wisdom saving throw.","Test fixture rolls {@damage 1d4}."],level:1,time:[{number:1,unit:"action"}],range:{type:"point",distance:{type:"feet",amount:30}},officialTextLayout:"Duplicate test layout."}}};
   else if(p.endsWith("/rules/"+fiveId))data={rulesetId:"dnd-5e",fingerprint,rule:{id:fiveId,name:"Test Mage",kind:"monster",definition:five}};
   else if(p.endsWith("/rules")&&q.get("category")==="originNpcPreset")data={rulesetId,fingerprint,rules:q.get("q")?.toLowerCase().includes("guard")?[{id:"npc-preset.guard",kind:"originNpcPreset",name:"Guard"}]:q.get("q")?.toLowerCase().includes("native mage")?[{id:"npc-preset.mage",kind:"originNpcPreset",name:"Native Mage"}]:[]};
   else if(p.endsWith("/rules")&&q.get("category")==="condition")data={rulesetId,fingerprint,rules:[{id:"condition.frightened",kind:"condition",name:"Frightened"}]};
   else if(p.endsWith("/rules")&&q.get("category")==="spell")data={rulesetId:"dnd-5-5e",fingerprint,rules:[{id:"spell.command",kind:"spell",name:"Command"}]};
   else if(p.endsWith("/rules")&&q.get("category")==="leveled-condition")data={rulesetId,fingerprint,rules:[]};
   else if(p.endsWith("/rules/condition.frightened"))data={rulesetId,fingerprint,rule:{id:"condition.frightened",kind:"condition",definition:{description:"Disadvantage on attacks and checks while the fear source is visible."}}};
   else if(p.endsWith("/rules/spell.command"))data={rulesetId:"dnd-5-5e",fingerprint,rule:{id:"spell.command",kind:"spell",definition:{name:"Command",entries:["A target must obey the command on a failed save."]}}};
   else if(p.endsWith("/rules/npc-preset.guard"))data={rulesetId,fingerprint,rule:{id:"npc-preset.guard",kind:"originNpcPreset",name:"Guard",definition:{}}};
   else if(p.endsWith("/npc-reference/npc-preset.guard"))data={contractVersion:1,rulesetId,fingerprint,ruleId:"npc-preset.guard",minimumLevel:1,maximumLevel:20,result:{level:2,originId:"species.dwarf",liveCombatReady:false,combatReference:{shieldEquipped:true,unresolved:[],weapons:[{profileId:"baseitem.shortspear.melee.strength.h1",name:"Shortspear",delivery:"melee",governingAbility:"strength",handsUsed:1,modifier:5,damageDice:[{count:1,faces:6,staticModifier:2,damageTypeId:"piercing"}],reachFeet:5,defense:"normal",requiresShieldStowed:false,status:"resolved"}]},loadout:[{itemId:"baseitem.shortspear",name:"Shortspear",quantity:1}],tactics:"Hold the entrance.",unmodeled:["Special interception procedure is adjudicated manually."],preview:{statblock:{...projection,creatureLevel:2,naturalAttackAccuracy:[],naturalAttackProfiles:[],referenceTraits:[],levelAbilities:[],resources:[]},encounterTalent:{name:"Watchful",description:"Notice hidden combatants.",procedure:"spot"}}}};
   else if(p.endsWith("/rules/npc-preset.mage"))data={rulesetId,fingerprint,rule:{id:"npc-preset.mage",kind:"originNpcPreset",name:"Native Mage",definition:{}}};
   else if(p.endsWith("/npc-reference/npc-preset.mage"))data={contractVersion:1,rulesetId,fingerprint,ruleId:"npc-preset.mage",minimumLevel:1,maximumLevel:20,result:{level:12,originId:"species.elf",liveCombatReady:false,combatReference:{weapons:[],unresolved:[],casting:{castingAbility:"intelligence",attackModifier:9,saveDc:16,maximumTier:6,resources:{resources:[{id:"resource.spell-points",maximum:73,recovery:"long-rest"}]},limitedPointTiers:[6],pointCostsByTier:{"1":2,"2":3,"3":5,"4":6,"5":7,"6":9},spells:[{spellId:"spell.fireball",tier:3,pointCost:5},{spellId:"spell.chain-lightning",tier:6,pointCost:9}]}},preview:{statblock:{...projection,creatureLevel:12,naturalAttackAccuracy:[],naturalAttackProfiles:[],referenceTraits:[],levelAbilities:[],resources:[]},classSpells:{castingAbility:"intelligence",maximumSpellTier:6,spells:[{spellId:"spell.fireball",status:"eligible"},{spellId:"spell.chain-lightning",status:"eligible"}]}}}};
   else if(p.endsWith("/rules/baseitem.shortspear"))data={rulesetId,fingerprint,rule:{id:"baseitem.shortspear",kind:"item",definition:{inventoryCategory:"weapon",equipmentTypeId:"equipment.weapon.shortspear"}}};
   else if(p.endsWith("/rules/equipment.weapon.shortspear"))data={rulesetId,fingerprint,rule:{id:"equipment.weapon.shortspear",kind:"equipment",definition:{description:"A pole weapon with a piercing profile.",reachFeet:5}}};
   else if(p.endsWith("/combatant-search"))data={contractVersion:1,rulesetId,fingerprint,matches:matches.filter(m=>(q.get("q")||"").toLowerCase().split(/\s+/).every(word=>m.name.toLowerCase().includes(word)))};
   else if(p.endsWith("/rules/"+nativeId))data={rulesetId,fingerprint,rule:{id:nativeId,name:"Red Dragon (native progression)",kind:"monster",definition:{id:nativeId,kind:"monster",definition:{progressionId:"dragon",minimumLevel:1,maximumLevel:20}}}};
   else if(p.endsWith("/rules/"+legacyId))data={rulesetId,fingerprint,rule:{id:legacyId,name:"Ancient Red Dragon",kind:"monster",definition:{id:legacyId,kind:"monster",definition:old}}};
   else if(p.endsWith("/creature-reference/"+nativeId))data={contractVersion:1,rulesetId,fingerprint,ruleId:nativeId,minimumLevel:1,maximumLevel:20,presets,selectedPresetId:q.get("preset")||"adult",preview:{...projection,creatureLevel:Number(q.get("level")||10)}};
   else return route.fulfill({status:404,json:{error:"not_found"}});
   return route.fulfill({json:data});
 });
 await page.goto(base);
 const setup=page.locator('[data-role="setup"]'), player=setup.locator('.bi-entry[data-alliance="players"]').first(), dragon=setup.locator('.bi-entry[data-alliance="enemies"]').first();
 await player.locator('[data-field="name"]').fill("Mira");
 await player.locator('[data-field="initiative"]').fill("20");
 await dragon.locator('[data-field="name"]').fill("Red Dragon");
 const list=dragon.locator('[data-role="monster-results"]');
 await list.getByText("Adult Red Dragon",{exact:true}).waitFor();
 assert.equal(await list.locator("button").count(),6);
 for(const p of presets)assert.ok(await list.getByText(p.name+" Red Dragon",{exact:true}).isVisible());
 assert.match(await list.innerText(),/Imported reference \(not a native progression\)/);
 await list.getByText("Adult Red Dragon",{exact:true}).click();
 await dragon.locator('[data-field="name"]').evaluate(e=>e.value).then(name=>assert.equal(name,"Adult Red Dragon"));
 await dragon.locator('[data-field="initiative"]').fill("10");
 await dragon.locator(".bi-scaled-statblock summary").click();
 const reference=dragon.locator(".bi-readonly-statblock");
 assert.match(await reference.innerText(),/Base AC: 9/);
 for(const label of ["Standard AC: 19","Touch AC: 12","Flat-Footed AC: 16","Exposed Touch AC: 9","Darkvision","Fire Breath","Dread Display","Rending Assault","Immunities: Fire"])assert.ok((await reference.innerText()).includes(label),label);
 assert.ok(requests.some(url=>url.includes("preset=adult")&&url.includes("level=10")));
 await dragon.locator(".bi-scaled-statblock summary").click();
 await setup.locator('[data-action="add-member"]').first().click();
 const ancient=setup.locator('.bi-entry[data-alliance="enemies"]').nth(1);
 await ancient.locator('[data-field="name"]').fill("Ancient Red Dragon");
 await ancient.locator('[data-role="monster-results"]').getByText("Ancient Red Dragon",{exact:true}).click();
 await ancient.locator('[data-field="initiative"]').fill("5");
 await setup.locator('[data-action="add-member"]').first().click();
 const guard=setup.locator('.bi-entry[data-alliance="enemies"]').nth(2);
 await guard.locator('[data-field="name"]').fill("Guard");
 await guard.locator('[data-role="monster-results"]').getByText("Guard",{exact:true}).click();
 await guard.locator('[data-field="initiative"]').fill("4");

 await setup.locator('[data-action="add-member"]').first().click();
 const nativeMage=setup.locator('.bi-entry[data-alliance="enemies"]').nth(3);
 await nativeMage.locator('[data-field="name"]').fill("Native Mage");
 await nativeMage.locator('[data-role="monster-results"]').getByText("Native Mage",{exact:true}).click();
 await nativeMage.locator('[data-field="initiative"]').fill("3");
 const contextPanel=setup.locator("[data-role='encounter-context']");
 await contextPanel.getByRole("button",{name:"Change",exact:true}).click();
 await setup.locator('[data-role="statblock-source"]').selectOption("dnd-5e");
 await contextPanel.getByRole("button",{name:"Done",exact:true}).click();
 assert.match(await contextPanel.innerText(),/Source: D&D 5e/i);
 await setup.locator('[data-action="add-member"]').first().click();
 const mage=setup.locator('.bi-entry[data-alliance="enemies"]').nth(4);
 await mage.locator('[data-field="name"]').fill("Test Mage");
 await mage.locator('[data-role="monster-results"]').getByText("Test Mage",{exact:true}).click();
 await mage.locator('[data-field="initiative"]').fill("8");
 // A manual roster label must not reopen search results after focus moves
 // into the editor, even if the debounced request returns later.
 await setup.locator('[data-action="add-member"]').first().click();
 const manualProbe=setup.locator('.bi-entry[data-alliance="enemies"]').last();
 await manualProbe.locator('[data-field="name"]').fill("QA unmatched actor");
 await manualProbe.locator('[data-field="initiative"]').fill("2");
 await page.waitForTimeout(350);
 assert.equal(await manualProbe.locator('[data-role="monster-results"]').isVisible(),false);
 await manualProbe.locator('[data-action="remove"]').click();
 const manual=mage.locator("[data-quick-stats-setup]");
 if(!(await manual.evaluate(e=>e.open)))await manual.locator(":scope > summary").click();
 await manual.locator('[data-quick-stat="int-score"]').fill("18");
 const editor=manual.locator('[data-role="manual-combat-reference"]');
 await editor.locator("summary").click();
 await editor.getByRole("button",{name:"Add reference entry"}).click();
 await editor.locator('[data-reference-field="name"]').fill("Encounter blast");
 await editor.locator('[data-reference-field="text"]').fill("A test-only special action.");
 await editor.locator('[data-reference-field="modifier"]').fill("7");
 await editor.locator('[data-reference-field="formula"]').fill("2d6+1");
 await editor.locator('[data-reference-field="maximum"]').fill("2");
 await editor.locator('[data-quick-stat="combat-notes"]').fill("Test-only encounter note.");
 await editor.getByRole("button",{name:"Paste multiple reference entries"}).click();
 await editor.getByRole("textbox",{name:"Pasted combat references"}).fill("[Actions]\nMixed blast | +4 to hit. Hit: 7 (2d6) fire damage plus 7 (2d6) cold damage.\n[Legendary actions]\nBurst (Costs 2 Actions) | A test action.\nStep | A test movement.\n[Limited uses]\nSpecial uses | 2 | Short rest\nLegendary actions | 3 | Start of turn");
 await editor.getByRole("button",{name:"Review pasted entries"}).click();
 await editor.getByRole("button",{name:"Add 5 pasted entries"}).click();

 await setup.getByRole("button",{name: /Standard Initiative/}).click();
 await setup.locator('[data-role="enemy-method"]').selectOption("individual");
 await setup.locator('[data-action="preview"]').click();
 const runner=page.locator(".bi-encounter-workspace"); await runner.waitFor();
 assert.deepEqual(await runner.locator(".bi-runner-member .bi-runner-member-identity strong").allTextContents(),["Mira","Adult Red Dragon","Test Mage","Ancient Red Dragon","Guard","Native Mage"]);
 await runner.getByRole("button",{name:"Inspect Adult Red Dragon",exact:true}).click();
 const inspector=runner.locator('[data-role="combatant-inspector"]');
 const stats=inspector.locator('[data-card-slot="quick-stats"]');await stats.waitFor();
 const text=await inspector.innerText();
 for(const label of ["Armor Class","Standard","Touch","Flat-Footed","Exposed Touch","Base AC","Fortitude","Reflex","Will","Fire Breath","Dread Display","Rending Assault","Perception","Darkvision"])assert.ok(text.includes(label),label);
 assert.match(text,/4d6 Fire/);
 assert.match(text,/Reach 10 ft/);
 await stats.getByRole("button",{name:"Roll Fortitude save: +9"}).click();
 assert.match(await stats.locator(".bi-reference-roll-result").first().innerText(),/Fortitude save: d20 .* \+9 = /);
 await stats.getByRole("button",{name:"Roll claw attack"}).click();
 assert.match(await stats.locator('.bi-attack-roll-controls [role="status"]').innerText(),/claw: d20 .* \+17 = /);
 await stats.getByRole("button",{name:"Roll Fire Breath: 4d6 Fire"}).click();
 assert.match(await stats.locator(".bi-reference-roll-result").filter({hasText:"Fire Breath:"}).innerText(),/Fire Breath: \[.*\] = /);
 const pool=inspector.locator(".bi-reference-pool").filter({hasText:"Dragon Breath"});
 assert.equal(await pool.count(),1,"Shared breath has one use pool");
 await pool.getByRole("button",{name:"Use 1 Dragon Breath"}).click();
 assert.equal(await pool.locator("output").innerText(),"0 / 1");
 await runner.getByRole("button",{name:"Add condition to Adult Red Dragon"}).click();
 await runner.locator('.bi-condition-picker:not([hidden]) [data-role="condition-search"]').fill("Frightened");
 await runner.locator(".bi-condition-result").getByText("Frightened",{exact:true}).click();
 await inspector.locator(".bi-condition-reference summary").filter({hasText:"Frightened"}).click();
 await inspector.getByText("Disadvantage on attacks and checks while the fear source is visible.").waitFor();
 await page.screenshot({path:"/tmp/bi-dm-dragon-1366.png",fullPage:false});

 await runner.getByRole("button",{name:"Inspect Ancient Red Dragon",exact:true}).click();
 await inspector.getByText("Rend",{exact:true}).waitFor();
 let legacy=await inspector.innerText();
 for(const label of ["Imported reference","Rend","Legendary Resistance","Pounce","Spellcasting","Fireball","Blindsight"])assert.ok(legacy.includes(label),label);
 await inspector.getByRole("button",{name:"Roll Rend: +17 to hit"}).click();
 assert.match(await inspector.locator(".bi-reference-roll-result").filter({hasText:"Rend:"}).innerText(),/Rend: d20/);
 await inspector.locator(".bi-inline-rule-reference summary").filter({hasText:"Command"}).click();
 await inspector.getByText("A target must obey the command on a failed save.").waitFor();
 await runner.getByRole("button",{name:"Inspect Test Mage"}).click();
 await inspector.getByText("Arcane Bolt",{exact:true}).waitFor();
 assert.equal(await runner.getByRole("button",{name:"Inspect Test Mage"}).innerText(),"Selected");
 assert.equal(await runner.getByRole("button",{name:"Inspect Mira"}).innerText(),"Details");
 assert.equal(await inspector.locator(".bi-inspector-header h3").innerText(),"Test Mage");
 // A taller turn header must not cover the inspector or its section links.
 await page.evaluate(()=>{
   const title=document.querySelector(".bi-workspace-title");
   window.scrollTo(0,title.getBoundingClientRect().top+window.scrollY+10);
 });
 await page.waitForFunction(()=>{
   const header=document.querySelector(".bi-workspace-title").getBoundingClientRect();
   const inspector=document.querySelector(".bi-combatant-inspector").getBoundingClientRect();
   return inspector.top>=header.bottom-1;
 });
 const actionsJump=inspector.getByRole("button",{name:"Jump to Actions",exact:true});
 await actionsJump.scrollIntoViewIfNeeded();
 const pageScroll=await page.evaluate(()=>window.scrollY);
 await actionsJump.click();
 assert.equal(await page.evaluate(()=>window.scrollY),pageScroll,"Docked navigation keeps the encounter viewport stable");
 assert.match(await page.evaluate(()=>document.activeElement?.textContent),/Arcane Bolt/);
 await inspector.getByRole("button",{name:"Jump to Spells",exact:true}).click();
 assert.match(await page.evaluate(()=>document.activeElement?.textContent),/Spellcasting/);
 await inspector.getByRole("button",{name:"Roll Mixed blast: 2d6 fire"}).waitFor();
 await inspector.getByRole("button",{name:"Roll Mixed blast: 2d6 cold"}).waitFor();
 await inspector.getByRole("button",{name:"Roll Mixed blast: 2d6 fire"}).click();
 await inspector.getByRole("button",{name:"Roll Mixed blast: 2d6 cold"}).click();
 assert.match(await inspector.locator(".bi-reference-roll-result").filter({hasText:"2d6 fire"}).innerText(),/Mixed blast: .* = \d+/);
 assert.match(await inspector.locator(".bi-reference-roll-result").filter({hasText:"2d6 cold"}).innerText(),/Mixed blast: .* = \d+/);

 assert.match(await inspector.locator(".bi-reference-pool").filter({hasText:"Special uses"}).innerText(),/2 \/ 2/);
 const shared=inspector.locator(".bi-reference-pool").filter({hasText:"Legendary actions"});
 await shared.getByRole("combobox",{name:"Legendary actions cost"}).selectOption({label:"Burst (Costs 2 Actions)"});
 await shared.getByRole("button",{name:"Spend Legendary actions"}).click();
 assert.match(await shared.innerText(),/1 \/ 3/);
 assert.ok(await shared.getByRole("button",{name:"Spend Legendary actions"}).isDisabled());
 assert.equal(await inspector.locator(".bi-legendary-actions").count(),0);

 const mageText=await inspector.innerText();
 for(const label of ["Armor Class","Arcane Bolt","Shock Wave","Parry","Spellcasting","Level 1 spell slots","Arcana"])assert.ok(mageText.includes(label),label);
 for(const label of ["Exposed Touch","Fortitude","Reflex"])assert.ok(!mageText.includes(label),label);
 await inspector.getByRole("button",{name:"Roll Arcane Bolt: +6 to hit"}).click();
 await inspector.getByRole("button",{name:"Roll Arcane Bolt: 2d6+2"}).click();
 await inspector.getByRole("button",{name:/Roll Shock Wave.*Recharge d6/}).click();
 await inspector.getByRole("button",{name:"Use 1 Level 1 spell slots"}).click();
 assert.equal(await inspector.locator(".bi-reference-pool").filter({hasText:"Level 1 spell slots"}).locator("output").innerText(),"3 / 4");
 await inspector.locator(".bi-inline-rule-reference summary").filter({hasText:"Command"}).click();
 await inspector.getByText("The target must make a Wisdom saving throw.").waitFor();
 const linked=inspector.locator(".bi-inline-rule-reference").filter({hasText:"Command"});
 assert.match(await linked.innerText(),/Range: 30 feet/);
 assert.ok(!(await linked.innerText()).includes("Duplicate test layout"));
 await linked.getByRole("button",{name:"Roll Command: 1d4"}).click();
 assert.match(await linked.innerText(),/Command: \[.*\] = /);
 await runner.getByRole("button",{name:"Add condition to Test Mage"}).click();
 await runner.locator('.bi-condition-picker:not([hidden]) [data-role="condition-search"]').fill("Prone");
 await runner.locator(".bi-condition-result").getByText("Prone",{exact:true}).click();
 await inspector.locator(".bi-condition-reference summary").filter({hasText:"Prone"}).click();
 await inspector.getByText("A prone creature can crawl or stand up.").waitFor();
 assert.ok(requests.some(url=>url.includes("/dnd-5e/rules?category=condition")&&url.includes("Prone")));
 await runner.getByRole("button",{name:"Add condition to Test Mage"}).click();
 const effectPicker=runner.locator(".bi-condition-picker:not([hidden])");
 await effectPicker.getByLabel("Effect reference type").selectOption("spell");
 await effectPicker.locator('[data-role="condition-search"]').fill("Command");
 await effectPicker.locator(".bi-condition-result").getByText("Command",{exact:true}).click();
 await inspector.locator(".bi-condition-reference summary").filter({hasText:"Command"}).click();
 const spellEffect=inspector.locator(".bi-condition-reference").filter({hasText:"Command"});
 await spellEffect.getByText("The target must make a Wisdom saving throw.").waitFor();
 assert.match(await spellEffect.innerText(),/Range: 30 feet/);
 // Health edits must not close or discard an already loaded rule reference.
 await inspector.getByRole("button",{name:"Adjust HP",exact:true}).click();
 const hpEditor=runner.locator(".bi-hp-adjust:visible");
 await hpEditor.locator("input").fill("1");
 await hpEditor.getByRole("button",{name:"Subtract HP modifier"}).click();
 await page.keyboard.press("Escape");
 assert.ok(await spellEffect.getByText("The target must make a Wisdom saving throw.").isVisible());
 assert.ok(await inspector.getByText("A prone creature can crawl or stand up.").isVisible());


 await page.screenshot({path:"/tmp/bi-dm-five-1366.png",fullPage:false});
 const dockHeight=await inspector.evaluate(el=>el.getBoundingClientRect().height);
 await runner.getByRole("button",{name:"Inspect Guard"}).click();
 await inspector.getByText("Hold the entrance.",{exact:true}).waitFor();
 assert.equal(await inspector.evaluate(el=>el.getBoundingClientRect().height),dockHeight,
   "Selecting a shorter reference must not collapse the docked inspector and move controls.");
 assert.match(await inspector.innerText(),/DM-controlled combat reference/);
 await inspector.getByRole("button",{name:/Roll Shortspear · Melee · Strength · 1 hand attack/}).click();
 await inspector.getByRole("button",{name:/Roll Shortspear · Melee · Strength · 1 hand damage/}).click();
 await inspector.locator(".bi-inline-rule-reference summary").filter({hasText:"Shortspear"}).click();
 await inspector.getByText(/A pole weapon with a piercing profile/).waitFor();
 await runner.getByRole("button",{name:"Inspect Native Mage"}).click();
 await inspector.getByText(/Save DC 16/).waitFor();
 await inspector.getByRole("button",{name:"Roll Intelligence: +9 to hit"}).click();
 const points=inspector.locator(".bi-reference-pool").filter({hasText:"Spell points"});
 const tier6=inspector.locator(".bi-reference-pool").filter({hasText:"Tier 6 spell use"});
 await points.getByRole("combobox",{name:"Spell points cost"}).selectOption({label:"Tier 6 (9 points)"});
 await points.getByRole("button",{name:"Spend Spell points"}).click();
 assert.equal(await points.locator("output").innerText(),"64 / 73");
 assert.equal(await tier6.locator("output").innerText(),"0 / 1");
 assert.ok(await points.getByRole("button",{name:"Spend Spell points"}).isDisabled());
 await tier6.getByRole("button",{name:"Reset Tier 6 spell use"}).click();
 assert.ok(await points.getByRole("button",{name:"Spend Spell points"}).isEnabled());

 for(const theme of ["light","dark"]){
  await page.evaluate(theme=>document.documentElement.dataset.bsTheme=theme,theme);
  for(const width of [1440,1024,800,390,320]){
   await page.setViewportSize({width,height:1000});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
  }
 }
 await page.reload(); await runner.waitFor({timeout:20000});
 assert.deepEqual(await runner.locator(".bi-runner-member .bi-runner-member-identity strong").allTextContents(),["Mira","Adult Red Dragon","Test Mage","Ancient Red Dragon","Guard","Native Mage"],"Reload restores the exact individual roster without a placeholder creature.");
 await runner.getByRole("button",{name:"Inspect Test Mage",exact:true}).click();
 await inspector.locator(".bi-reference-entry").getByText("Encounter blast",{exact:true}).waitFor();
 await inspector.locator(".bi-condition-reference summary").filter({hasText:"Command"}).click();
 await inspector.locator(".bi-condition-reference").filter({hasText:"Command"}).getByText("The target must make a Wisdom saving throw.").waitFor();
 assert.match(await inspector.locator(".bi-quick-ability").filter({hasText:"INT"}).innerText(),/INT\s+18/);
 await inspector.getByRole("button",{name:"Roll Encounter blast: 2d6+1"}).click();
 assert.match(await inspector.innerText(),/Encounter blast: \[.*\] \+1 =/);
 assert.match(await inspector.innerText(),/Test-only encounter note/);
 assert.equal(await inspector.locator(".bi-reference-pool").filter({hasText:"Encounter blast"}).locator("output").innerText(),"2 / 2");
 await runner.getByRole("button",{name:"Inspect Adult Red Dragon",exact:true}).click();
 await inspector.getByText("Fire Breath",{exact:true}).waitFor();
 assert.equal(await inspector.locator(".bi-reference-pool").filter({hasText:"Dragon Breath"}).locator("output").innerText(),"0 / 1");
 await inspector.getByRole("button",{name:"Reset Dragon Breath"}).click();
 assert.equal(await inspector.locator(".bi-reference-pool").filter({hasText:"Dragon Breath"}).locator("output").innerText(),"1 / 1");

 assert.deepEqual(errors,[]);
 console.log("Native and 5e statblocks, independently ordered turns, source-specific conditions, spellcasting and rolls, reload, mobile and dark/light passed.");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
