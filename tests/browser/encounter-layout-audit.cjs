const {createRequire}=require("node:module");
const path=require("node:path");
const fs=require("node:fs");
const os=require("node:os");
const assert=require("node:assert/strict");
const {chromium}=createRequire(path.resolve(__dirname,"../../src/BlockInitiative.Web/Client/package.json"))("playwright");
const base=process.env.BLOCK_INITIATIVE_TEST_URL||"http://127.0.0.1:5198/";
assert.ok(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname));
const output=fs.mkdtempSync(path.join(os.tmpdir(),"bi-layout-audit-"));
(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.setDefaultTimeout(10000);
 let errors=[]; page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);
 await page.addStyleTag({content:"body{margin:0;padding:0 24px;font-size:16px;font-family:system-ui;background:#f5f6f7;--bs-body-bg:#fff;--bs-body-color:#222;--bs-secondary-color:#555} @media(max-width:600px){body{padding:0 10px}}"});
 const setup=page.locator('[data-role="setup"]');
 await setup.locator('[data-action="add-player"]').click();
 await setup.locator('[data-action="add-member"]').first().click();
 const players=setup.locator('.bi-entry[data-alliance="players"]');
 const enemies=setup.locator('.bi-entry[data-alliance="enemies"]');
 async function fill(row,name,initiative,ac,mod){
  await row.locator('[data-field="name"]').fill(name);
  await row.locator('[data-field="modifier"]').fill(String(mod));
  await row.locator('[data-field="initiative"]').fill(String(initiative));
  await row.locator('[data-role="setup-armor-class"]').fill(String(ac));
 }
 await fill(players.nth(0),"A long player character name, the first of their house",19,16,4);
 await fill(players.nth(1),"Mira",14,15,-2);
 await fill(enemies.nth(0),"Giant Armored Sentinel",10,18,3);
 await fill(enemies.nth(1),"CreatureWithAnExtremelyLongUnbrokenNameForLayout",8,13,-1);
 await enemies.nth(1).locator('[data-role="combatant-procedure"] select').first().selectOption("advanced");
 await enemies.nth(1).getByRole("button",{name:"Apply combatant type"}).click();
 await enemies.nth(1).getByRole("button",{name:"+ Component or pool"}).click();
 const part=enemies.nth(1).locator("[data-procedure-part]").first();
 await part.locator('input:not([type="number"]):not([type="checkbox"])').first().fill("LongShieldComponentNameWithoutSpaces");
 await part.locator('input[data-combat-field="component-maximum"]').fill("2500");
 await part.locator('input[data-combat-field="component-current"]').fill("2250");
 for(let i=0;i<2;i++){
 const row=enemies.nth(i);
 await row.locator('[data-role="hp-summary"]').click();
 await row.locator('input[data-combat-field="max-hp"]').fill("12345");
 await row.locator('[data-field="name"]').click();
 }
 // A direct check of element dimensions catches clipping that page-level
 // scroll-width tests miss. Text input values scroll natively; check their boxes.
 const widths=[1600,1363,1270,1200,1024,920,800,600,390,320];
 async function audit(label,width){
  await page.setViewportSize({width,height:1000}); await page.waitForTimeout(120);
  const result=await page.evaluate(()=>{
    const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility==="visible"&&e.checkVisibility({contentVisibilityAuto:true,visibilityProperty:true})&&(!e.closest("details:not([open])")||Boolean(e.closest("summary")));
    const rect=e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]};
    const root=document.querySelector('#tool-root');
    const items=[...root.querySelectorAll("button,summary,label,p,small,strong,div,span")].filter(e=>visible(e)&&e.clientWidth>3&&e.clientHeight>3&&(e.matches("button,summary")||Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim().length>1)));
    const clipped=items.filter(e=>e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+3).map(e=>({tag:e.tagName,cls:e.className,txt:(e.textContent||"").trim().slice(0,90),box:rect(e),scroll:[e.scrollWidth,e.scrollHeight],client:[e.clientWidth,e.clientHeight]})).slice(0,25);
    const roster=[...root.querySelectorAll(".bi-roster-entry")].filter(visible).slice(0,5).map(e=>{
      const fields=[...e.querySelectorAll('[data-role="name-field"] input,[data-field="modifier"],[data-field="initiative"],.bi-roll-line select,.bi-roll-line button,[data-role="setup-armor-class"],.bi-setup-ac-profiles summary,[data-role="hp-summary"],[data-action="remove"]')].filter(visible).filter(e=>!e.closest("[hidden]"));
      return {name:e.querySelector('[data-field="name"]')?.value,fields:fields.map(x=>({id:x.dataset.role||x.dataset.field||x.getAttribute("aria-label")||x.textContent.trim().slice(0,20),box:rect(x)}))};
    });
    const outside=[...root.querySelectorAll("button,input,select,summary")].filter(e=>visible(e)).filter(e=>{let r=e.getBoundingClientRect();return r.width>0&&(r.left<0||r.right>innerWidth+1)}).map(e=>({text:(e.textContent||e.value||"").slice(0,50),box:rect(e)}));
    const title=root.querySelector(".bi-workspace-title");
    const advance=root.querySelector(".bi-encounter-workspace>.bi-actions.bi-primary");
    const sticky=title&&advance?[getComputedStyle(title).position,getComputedStyle(advance).position]:null;
    return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,clipped,outside,roster,sticky};
  });
  assert.equal(result.pageWidth,width,`${label} at ${width}px: document overflow`);
  assert.deepEqual(result.clipped,[],`${label} at ${width}px: clipped control or text`);
  assert.deepEqual(result.outside,[],`${label} at ${width}px: visible control outside viewport`);
  if(label==="runner"&&width<=850)assert.deepEqual(result.sticky,["static","sticky"],"Only turn controls should stick on mobile");
  if(label==="setup"&&width>920){
   // Each dense roster row is one aligned control line; the player and enemy
   // tracks must have identical x coordinates even though only enemies show HP.
   const rows=result.roster;
   for(const row of rows){
    const controls=row.fields.sort((a,b)=>a.box[0]-b.box[0]);
    const reference=controls[0].box;
    for(let i=0;i<controls.length;i++){
     const {box,id}=controls[i];
     assert.ok(Math.abs(box[1]-reference[1])<=1&&Math.abs(box[3]-reference[3])<=1,`${width}px ${row.name}: ${id} misaligned`);
     if(i)assert.ok(controls[i-1].box[2]<=box[0],`${width}px ${row.name}: overlapping controls`);
    }
   }
   for(const row of rows.slice(1)){
    for(const field of rows[0].fields){
     const match=row.fields.find(x=>x.id===field.id);
     if(match)assert.ok(Math.abs(match.box[0]-field.box[0])<=1,`${width}px: ${field.id} column misaligned`);
    }
   }
  }
  console.log(`${label} ${width}px: fits, controls clear`);
  if([1363,1024,390].includes(width))await page.screenshot({path:path.join(output,label+"-"+width+".png"),fullPage:true});
  return result;
 }
 for (const width of widths) await audit("setup",width);
 for(const width of [1363,800,390,320]){
  await page.setViewportSize({width,height:1000});
  const profiles=enemies.nth(0).locator(".bi-setup-ac-profiles summary");
  await profiles.click();await audit("setup-ac-open",width);await profiles.click();
  await enemies.nth(0).locator('[data-role="hp-summary"]').click();await audit("setup-hp-open",width);await page.keyboard.press("Escape");
 }
 await page.setViewportSize({width:1440,height:1000});
 await setup.locator('[data-action="preview"]').click();
 const runner=page.locator(".bi-encounter-workspace"); await runner.waitFor();
 await runner.getByRole("button",{name:"Inspect CreatureWithAnExtremelyLongUnbrokenNameForLayout"}).click();
 const card=runner.locator(".bi-runner-member").filter({hasText:"CreatureWithAnExtremelyLongUnbrokenNameForLayout"});
 await card.getByRole("button",{name:"Add condition to CreatureWithAnExtremelyLongUnbrokenNameForLayout"}).click();
 await card.locator('[data-role="condition-search"]').fill("VeryLongConditionNameWithoutBreaks");
 await card.getByRole("button",{name:"Add manually",exact:true}).click();
 await page.keyboard.press("Escape");
 for(const width of widths) await audit("runner",width);
 for(const width of [1363,800,390,320]){
  await page.setViewportSize({width,height:1000});
  await card.locator('[data-role="hp-summary"]').click();await audit("runner-hp-open",width);await page.keyboard.press("Escape");
  await card.getByRole("button",{name:"Add condition to CreatureWithAnExtremelyLongUnbrokenNameForLayout"}).click();await audit("runner-condition-open",width);await page.keyboard.press("Escape");
  const legendary=runner.locator('[data-role="combatant-inspector"] .bi-legendary-actions summary');
  await legendary.click();await audit("runner-legendary-open",width);await legendary.click();
 }
 assert.deepEqual(errors,[]);
 console.log("Screenshots:",output); console.log("Page errors:",errors);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
