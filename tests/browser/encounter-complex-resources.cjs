const assert=require("node:assert/strict");
const {createRequire}=require("node:module");
const path=require("node:path");
const {chromium}=createRequire(path.resolve(__dirname,"../../src/BlockInitiative.Web/Client/package.json"))("playwright");
const base=process.env.BLOCK_INITIATIVE_TEST_URL||"http://127.0.0.1:5198/";
assert.ok(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname));

(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
 const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
 page.on("pageerror",error=>errors.push(error.message));
 await page.goto(base);
 const setup=page.locator('[data-role="setup"]');
 await setup.getByRole("button",{name:/Standard Initiative/}).click();
 await setup.locator('[data-role="enemy-method"]').selectOption("individual");
 const hero=setup.locator('.bi-entry[data-alliance="players"]').first();
 await hero.locator('[data-field="name"]').fill("Hero");
 await hero.locator('[data-field="initiative"]').fill("20");
 const enemies=setup.locator('.bi-entry[data-alliance="enemies"]'),enemy=enemies.first();
 await enemy.locator('[data-field="name"]').fill("Test construct");
 await enemy.locator('[data-field="initiative"]').fill("12");
 await enemy.locator('[data-role="setup-armor-class"]').fill("15");
 await enemy.locator('[data-role="hp-summary"]').click();
 await enemy.locator('input[data-combat-field="max-hp"]').fill("40");
 await enemy.getByLabel("Temporary HP",{exact:true}).fill("3");
 await page.keyboard.press("Escape");
 async function paste(row,text,replace=false){
    const manual=row.locator("[data-quick-stats-setup]");
    if(!await manual.evaluate(el=>el.open))await manual.locator(":scope > summary").click();
    const editor=manual.locator('[data-role="manual-combat-reference"]');
    if(!await editor.evaluate(el=>el.open))await editor.locator(":scope > summary").click();
    await editor.getByRole("button",{name:"Paste multiple reference entries"}).click();
    await editor.getByRole("textbox",{name:"Pasted combat references"}).fill(text);
    if(replace)await editor.getByText("Replace existing encounter-specific entries (keep catalog reference)",{exact:true}).click();
    await editor.getByRole("button",{name:"Review pasted entries"}).click();
    await editor.getByRole("button",{name:/Add \d+ pasted entries/}).click();
    const entry=editor.locator(".bi-manual-reference-row").first();
    assert.equal(await entry.getByRole("button").first().getAttribute("aria-expanded"),"false","Bulk entries remain compact until edited.");
    await manual.locator(":scope > summary").click();
 }
 await paste(enemy,"[Actions]\nSpark | +4 to hit. Hit: 1d6 lightning damage.\n[Limited uses]\nBoost | 2 | Rest");
 for(let i=1;i<10;i++){
    await setup.getByRole("button",{name:"+ Another Test construct",exact:true}).click();
    await enemies.nth(i).locator('[data-field="initiative"]').fill(String(12-i));
 }
 await setup.locator('[data-action="preview"]').click();
 const runner=page.locator(".bi-encounter-workspace");await runner.waitFor();
 // The setup start button is reached near the bottom of a tall roster.
 // The active row must be revealed below the sticky controls on start and
 // on subsequent turn advancement, without clipping either header.
 const activeVisible=()=>page.evaluate(()=>{
   const row=document.querySelector("[data-runner-block].bi-active"),header=document.querySelector(".bi-workspace-column-head");
   if(!row||!header)return false;
   const r=row.getBoundingClientRect(),h=header.getBoundingClientRect();
   return r.top>=h.bottom-3&&r.top<window.innerHeight-30;
 });
 await page.waitForFunction(()=>{const row=document.querySelector("[data-runner-block].bi-active"),head=document.querySelector(".bi-workspace-column-head");return row&&head&&row.getBoundingClientRect().top>=head.getBoundingClientRect().bottom-3&&row.getBoundingClientRect().top<window.innerHeight-30;});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert.equal(await activeVisible(),true);

 const card=name=>runner.locator(".bi-runner-member").filter({has:page.getByRole("button",{name:"Inspect "+name,exact:true})});
 const first=card("Test construct 1"),second=card("Test construct 2");
 assert.equal(await first.locator('[data-role="hp-summary"]').innerText(),"40 / 40 +3 temp");
 assert.equal(await second.locator('[data-role="hp-summary"]').innerText(),"40 / 40","New copies begin at normal full HP, not inherited runtime buffers.");
 const inspector=runner.locator('[data-role="combatant-inspector"]');
 await second.getByRole("button",{name:"Inspect Test construct 2"}).click();
 await inspector.getByRole("button",{name:"Roll Spark: 1d6 lightning"}).waitFor();
 const identity=await first.getAttribute("data-combatant-id");
 assert.notEqual(identity,await second.getAttribute("data-combatant-id"));
 await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
 await runner.getByRole("button",{name:"Next turn",exact:true}).click();
 await page.waitForFunction(()=>document.querySelector(".bi-workspace-title h3")?.textContent.includes("Test construct 1"));
 await page.waitForFunction(()=>{const row=document.querySelector("[data-runner-block].bi-active"),head=document.querySelector(".bi-workspace-column-head");return row&&head&&row.getBoundingClientRect().top>=head.getBoundingClientRect().bottom-3&&row.getBoundingClientRect().top<window.innerHeight-30;});
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 assert.equal(await activeVisible(),true);

 await runner.getByRole("button",{name:"Add / edit combatants"}).click();
 await paste(enemies.first(),"[Actions]\nFrost | +5 to hit. Hit: 2d6 cold damage.",true);
 await setup.locator('[data-action="preview"]').click();await runner.waitFor();
 await first.getByRole("button",{name:"Inspect Test construct 1"}).click();
 assert.equal(await first.getAttribute("data-combatant-id"),identity);
 await inspector.getByRole("button",{name:"Roll Frost: 2d6 cold"}).waitFor();
 assert.equal(await inspector.getByRole("button",{name:"Roll Spark: 1d6 lightning"}).count(),0);
 await second.getByRole("button",{name:"Inspect Test construct 2"}).click();
 await inspector.getByRole("button",{name:"Roll Spark: 1d6 lightning"}).waitFor();
 await page.reload();await runner.waitFor();
 await first.getByRole("button",{name:"Inspect Test construct 1"}).click();
 await inspector.getByRole("button",{name:"Roll Frost: 2d6 cold"}).waitFor();
 assert.equal(await inspector.getByRole("button",{name:"Roll Spark: 1d6 lightning"}).count(),0);
 assert.deepEqual(errors,[]);
 console.log("Individual duplicate reference, independent health, compact batch review, phase replacement and save recovery passed.");
 await browser.close();
})().catch(error=>{console.error(error);process.exit(1)});
