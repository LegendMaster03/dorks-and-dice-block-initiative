const {createRequire}=require("node:module");
const path=require("node:path");
const assert=require("node:assert/strict");
const client=createRequire(path.resolve(__dirname,"../../src/BlockInitiative.Web/Client/package.json"));
const {chromium}=client("playwright");
(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(10000);
 const base=process.env.BLOCK_INITIATIVE_TEST_URL||"http://127.0.0.1:5198/";
 assert.ok(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname));
 const errors=[]; page.on("pageerror",e=>errors.push(e.message));
 const fingerprint="a".repeat(64), rulesetId="first-party-001",ruleId="monster.wolf";
 const dice={count:1,faces:6,staticModifier:0,damageTypeId:"piercing"};
 const values={"hit-points.maximum":{status:"resolved",value:7},"initiative":{status:"resolved",value:2},"ac.normal":{status:"resolved",value:13},"movement.walk":{status:"resolved",value:40}};
 const projection={status:"partial",creatureLevel:2,values,naturalAttackAccuracy:[{profileId:"bite",modifier:3}],naturalAttackProfiles:[{profileId:"bite",damageDice:[dice]}]};
 // Simulated hosted gateway, with the real local initiative API and host theme tokens.
 await page.route(base,route=>route.fulfill({contentType:"text/html",body:'<!doctype html><html><head><style>html{--bs-body-bg:#fff;--bs-body-color:#22272b;--bs-secondary-color:#545b61}html[data-bs-theme="dark"]{--bs-body-bg:#24272a;--bs-body-color:#e0e2e4;--bs-secondary-color:#aeb4bb}body{background:var(--bs-body-bg);color:var(--bs-body-color)}</style></head><body><main id="tool-root" data-tool-context-url="/mock-context"></main><script type="module" src="/app.js"></script></body></html>'}));
 await page.route("**/mock-context",route=>route.fulfill({json:{toolSlug:"block-initiative",siteMode:"dorks-and-dice",apiBaseUrl:"/mock",user:null}}));
 await page.route("**/mock/upstream/api/**",route=>route.continue({url:route.request().url().replace("/mock/upstream","")}));
 await page.route("**/tool-host/registrations/rules-core/api/upstream/**",route=>{
    const url=new URL(route.request().url());
    const p=url.pathname;
    const q=url.searchParams;
    let data;
    if(p.endsWith("/rulesets"))data={rulesets:[{id:rulesetId,capabilities:{read:true,combatantTypes:["standard","advanced","swarm"]}}]};
    else if(p.endsWith("/rules"))data={rulesetId,fingerprint,total:1,rules:[{id:ruleId,name:"Wolf",kind:"monster"}]};
    else if(p.endsWith("/rules/"+ruleId))data={rulesetId,fingerprint,rule:{id:ruleId,name:"Wolf",kind:"monster",definition:{id:ruleId,kind:"monster",definition:{progressionId:"wolf",hp:{average:7},ac:[13]}}}};
    else if(p.endsWith("/creature-reference/"+ruleId))data={contractVersion:1,rulesetId,fingerprint,ruleId,minimumLevel:1,maximumLevel:10,presets:[],preview:projection};
    else if(p.endsWith("/combatant-reference/"+ruleId)){
       const type=q.get("type");
       if(type==="advanced")data={contractVersion:1,rulesetId,fingerprint,ruleId,combatantType:type,preview:{...projection,advancedComponents:[{id:"legs",functionId:"locomotion",movementMode:"walk",impairedSpeedPercent:50}]}};
       else data={contractVersion:1,rulesetId,fingerprint,ruleId,combatantType:type,preview:{status:"preview",maximumHitPoints:14,bloodiedAtHitPoints:6,initiativeModifier:2,movementSpeeds:{walk:40},footprintSizeId:"size.medium",attack:{profileId:"bite",attackBonus:3,damageDice:[{...dice,count:2}]}},bloodiedAttack:{profileId:"bite",attackBonus:3,damageDice:[dice]}};
    }else data={error:"not_found"};
    return route.fulfill({json:data});
 });
 await page.goto(base);
 const setup=page.locator('[data-role="setup"]');
 const sourceControl=setup.locator("[data-role='statblock-source-control']");
 const context=setup.locator("[data-role='encounter-context']");
 await context.waitFor({state:"visible"});
 assert.equal(await sourceControl.isVisible(),false,"Context controls are collapsed initially");
 assert.match(await context.innerText(),/Source: Dorks & Dice/);
 await context.getByRole("button",{name:"Change",exact:true}).click();
 await sourceControl.waitFor({state:"visible"});
 assert.equal(await sourceControl.evaluate(el=>Boolean(el.closest("[data-role='encounter-context']")) && !el.closest(".bi-sides")),true,"Source is separate from combatant setup");
 await context.getByRole("button",{name:"Done",exact:true}).click();

 const player=setup.locator('.bi-entry[data-alliance="players"]').first();
 await player.locator('[data-field="name"]').fill("Mira");
 await player.locator('[data-field="initiative"]').fill("20");
 const enemy=setup.locator('.bi-entry[data-alliance="enemies"]').first();
 await enemy.locator('[data-field="name"]').fill("Wolf");
 await enemy.locator('[data-role="monster-results"] button').first().click();
 await enemy.locator('[data-field="initiative"]').fill("10");
 const reference=enemy.locator(".bi-roster-reference");
 async function verifyReference(disclosure){
   for (const theme of ["light","dark"]) {
    await page.evaluate(theme=>document.documentElement.dataset.bsTheme=theme,theme);
    for (const width of [1440,1363,800,390,320]) {
     await page.setViewportSize({width,height:1000});
     await page.mouse.move(0,0);
     const layout=await reference.evaluate((el,selector)=>{
       const button=el.querySelector(selector), source=el.querySelector("[data-role='selected-statblock-source']");
       const row=el.closest(".bi-entry");
       const name=row.querySelector("[data-field='name']"), modifier=row.querySelector("[data-field='modifier']");
       const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height}};
       const style=getComputedStyle(button);
       return {button:rect(button),source:rect(source),name:rect(name),modifier:rect(modifier),radius:parseFloat(style.borderTopLeftRadius),fontWeight:style.fontWeight,background:style.backgroundColor,color:style.color};
     },disclosure);
     assert.equal(layout.background,theme==="dark"?"rgb(36, 39, 42)":"rgb(255, 255, 255)","Disclosure follows the host panel theme");
     assert.equal(layout.color,theme==="dark"?"rgb(224, 226, 228)":"rgb(34, 39, 43)","Disclosure follows the host text theme");
     assert.ok(layout.radius>0 && Number(layout.fontWeight)>=600,"Scaled statblock uses the disclosure style");
     assert.ok(layout.button.left>=0 && layout.button.right<=width+1,"Reference disclosure remains inside viewport");
     assert.ok(layout.source.top>=layout.name.bottom-1,"Source is beneath the main row");
     assert.ok(layout.button.top>=layout.name.bottom-1,"Disclosure is beneath the main row");
     if(width>920){
       assert.ok(Math.abs(layout.name.top-layout.modifier.top)<=1,"Native name and modifier align");
       assert.ok(layout.source.right<=layout.button.left+1,"Disclosure follows its source");
     }
     if(disclosure==="summary"){
       const summary=reference.locator("details > summary");
       const before=await summary.evaluate(el=>{
         const rect=el.getBoundingClientRect();
         return {x:rect.left,y:rect.top+window.scrollY,width:rect.width,height:rect.height};
       });
       await summary.click();
       const after=await summary.evaluate(el=>{
         const rect=el.getBoundingClientRect();
         return {x:rect.left,y:rect.top+window.scrollY,width:rect.width,height:rect.height};
       });
       for(const key of Object.keys(before))assert.ok(Math.abs(before[key]-after[key])<=1,`Disclosure ${key} changed when expanded at ${width}px / ${theme}`);
       const bounds=await reference.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth}));
       assert.ok(bounds.scrollWidth<=bounds.width+1,"Expanded reference stays within the roster");
       await summary.click();
     }
      if(width===1363 && process.env.BI_REFERENCE_SCREENSHOTS && disclosure.includes("data-open")) {
        await enemy.screenshot({path:process.env.BI_REFERENCE_SCREENSHOTS+"/statblock-"+theme+".png"});
      }
    }
   }
   await page.evaluate(()=>document.documentElement.dataset.bsTheme="light");
   await page.setViewportSize({width:1440,height:1000});
 }
 await verifyReference("summary");
 const panel=enemy.locator('[data-role="combatant-procedure"]');
 await panel.getByLabel("Combatant type").selectOption("advanced");
 await panel.getByRole("button",{name:"Apply combatant type"}).click();
 await panel.locator('[data-procedure-part]').first().waitFor();
 assert.match(await panel.innerText(),/legs/);
 await panel.getByLabel("Combatant type").selectOption("swarm");
 await panel.getByRole("button",{name:"Apply combatant type"}).click();
 await panel.getByText("Bloodied at 6 HP",{exact:false}).waitFor();
 assert.equal(await enemy.locator("input[data-combat-field='max-hp']").inputValue(),"14");
 await setup.locator('[data-action="preview"]').click();
 const runner=page.locator(".bi-encounter-workspace"); await runner.waitFor();
 await runner.getByRole("button",{name:"Inspect Wolf"}).click();
 const inspector=runner.locator('[data-role="combatant-inspector"]');
 assert.match(await inspector.innerText(),/Bloodied at 6 HP/);
 const stat=inspector.locator('[data-card-slot="quick-stats"]');
 if(await stat.locator("details").getAttribute("open")===null)await stat.locator("summary").click();
 assert.match(await stat.innerText(),/2d6/);
 const wolf=runner.locator('.bi-runner-member').filter({hasText:"Wolf"}).first();
 await wolf.locator('[data-role="hp-summary"]').click();
 const hp=wolf.locator("input[data-combat-field='current-hp']");
 await hp.fill("6");await hp.blur();
 await page.waitForTimeout(200);
 assert.match(await stat.innerText(),/1d6/);
 assert.doesNotMatch(await stat.innerText(),/2d6/);
 await page.waitForTimeout(500);await page.reload();await runner.waitFor();
 await runner.getByRole("button",{name:"Inspect Wolf"}).click();
 assert.match(await inspector.innerText(),/Bloodied at 6 HP/);
 await runner.getByRole("button",{name:"Add / edit combatants"}).click();
 assert.equal(await enemy.locator("input[data-combat-field='current-hp']").inputValue(),"6");
 assert.equal(await panel.getByLabel("Combatant type").isDisabled(),true);
 const savedReference=reference.locator("[data-open-saved-reference]");
 await savedReference.waitFor();
 await verifyReference("[data-open-saved-reference]");
 const savedPosition=await savedReference.evaluate(el=>{
   const r=el.getBoundingClientRect();
   return {x:r.left,y:r.top+window.scrollY,width:r.width,height:r.height};
 });
 await savedReference.click();
 await reference.locator("details[open] > summary").waitFor();
 const hydratedPosition=await reference.locator("details[open] > summary").evaluate(el=>{
   const r=el.getBoundingClientRect();
   return {x:r.left,y:r.top+window.scrollY,width:r.width,height:r.height};
 });
 for(const key of Object.keys(savedPosition))assert.ok(Math.abs(savedPosition[key]-hydratedPosition[key])<=1,`Saved disclosure ${key} changed when opened`);
 assert.match(await reference.innerText(),/Level 2/);
 assert.equal(await reference.locator("details > summary").evaluate(e=>e===document.activeElement),true);
 await reference.locator("details > summary").click();
 await verifyReference("summary");
 await setup.locator('[data-action="preview"]').click();
 await runner.waitFor();
 assert.match(await wolf.innerText(),/6 \/ 14/);
 assert.deepEqual(errors,[]);
 console.log("Native advertised type, authored component, Swarm projection and damage profiles, recovery passed (mock Rules Core, real initiative API).");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
