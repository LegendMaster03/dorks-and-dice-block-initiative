const assert=require("node:assert/strict");
const {createRequire}=require("node:module");
const path=require("node:path");
const {chromium}=createRequire(path.resolve(__dirname,"../../src/BlockInitiative.Web/Client/package.json"))("playwright");
const base=process.env.BLOCK_INITIATIVE_TEST_URL||"http://127.0.0.1:5198/";
assert.ok(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname));

(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
 const p=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 await p.goto(base);
 const setup=p.locator('[data-role="setup"]'),players=setup.locator('.bi-entry[data-alliance="players"]'),enemies=setup.locator('.bi-entry[data-alliance="enemies"]');
 await setup.getByRole("button",{name:/Standard Initiative/}).click();
 await setup.locator('[data-role="enemy-method"]').selectOption("individual");
 async function fill(row,name,initiative,hp){
    await row.locator('[data-field="name"]').fill(name);
    await row.locator('[data-field="initiative"]').fill(String(initiative));
    if(hp){await row.locator('[data-role="hp-summary"]').click();
        await row.locator('input[data-combat-field="max-hp"]').fill(String(hp));await p.keyboard.press("Escape");}
 }
 await fill(players.first(),"Ari",20,30);
 await fill(enemies.first(),"Opponent",10,40);
 const planning=setup.locator('[data-role="encounter-notebook"]');
 await planning.locator("summary").click();
 await planning.getByLabel("Encounter phase").fill("First phase");
 await planning.getByLabel("Encounter-wide notes").fill("Hazard at initiative 20. Track shared progress across phases.");
 await planning.getByLabel("New encounter counter name").fill("Phase progress");
 await planning.getByLabel("New encounter counter value").fill("3");
 await planning.getByRole("button",{name:"Add counter",exact:true}).click();
 await planning.getByLabel("Phase progress counter").waitFor();
 await setup.locator('[data-action="preview"]').click();
 const runner=p.locator(".bi-encounter-workspace");await runner.waitFor();
 const card=name=>runner.locator(".bi-runner-member").filter({has:p.locator(".bi-runner-member-identity strong").filter({hasText:name})});
 const title=runner.locator(".bi-workspace-title");
 const notebook=title.locator('[data-role="encounter-notebook"]');
 assert.match(await notebook.locator("summary").innerText(),/First phase.*Phase progress: 3/);
 await notebook.locator("summary").click();
 await notebook.getByRole("button",{name:"Increase Phase progress",exact:true}).click();
 await notebook.getByLabel("Encounter phase").fill("Second phase");
 assert.match(await notebook.locator("summary").innerText(),/Second phase.*Phase progress: 4/);
 await notebook.locator("summary").click();

 await card("Opponent").getByRole("button",{name:"Add condition to Opponent"}).click();
 const picker=card("Opponent").locator(".bi-condition-picker:not([hidden])");
 await picker.locator('[data-role="condition-search"]').fill("Test restraint");
 await picker.getByRole("button",{name:"Add manually",exact:true}).click();
 await runner.locator('[data-role="combatant-inspector"]').getByRole("heading",{name:"Opponent",exact:true}).waitFor();
 const follow=name=>title.locator(".bi-follow-up-row").filter({hasText:name});
 await runner.getByRole("button",{name:"Inspect Ari"}).click();
 assert.match(await card("Ari").locator('[data-role="hp-summary"]').innerText(),/30 \/ 30/);
 async function add(actor,description,timing,round){
    await title.getByRole("button",{name:"+ Follow-up",exact:true}).click();
    await title.getByLabel("Follow-up combatant").selectOption({label:actor});
    await title.getByLabel("Follow-up description").fill(description);
    await title.getByLabel("Follow-up timing").selectOption(timing);
    if(round)await title.getByLabel("Due round").fill(String(round));
    await title.getByRole("button",{name:"Add follow-up",exact:true}).click();
    await follow(description).waitFor();
 }
 await add("Ari","Maintain effect after damage","damage");
 await add("Ari","Ready action when ally moves","manual");
 await add("Opponent","Resolve delayed effect","turn-start",2);
 // Temporary HP is an independent encounter-local pool, not a change to max HP.
 await card("Opponent").locator('[data-role="hp-summary"]').click();
 await card("Opponent").getByLabel("Temporary HP",{exact:true}).fill("9");
 await card("Opponent").locator(".bi-hp-adjust input").fill("6");
 await card("Opponent").getByRole("button",{name:"Subtract HP modifier"}).click();
 await p.keyboard.press("Escape");
 assert.match(await card("Opponent").locator('[data-role="hp-summary"]').innerText(),/40 \/ 40 \+3 temp/);
 await card("Ari").locator('[data-role="hp-summary"]').click();
 await card("Ari").locator(".bi-hp-adjust input").fill("6");
 await card("Ari").getByRole("button",{name:"Subtract HP modifier"}).click();
 await card("Ari").locator(".bi-hp-adjust input").fill("9");
 await card("Ari").getByRole("button",{name:"Subtract HP modifier"}).click();
 await p.keyboard.press("Escape");
 assert.match(await card("Ari").locator('[data-role="hp-summary"]').innerText(),/15 \/ 30/);
 assert.match(await title.locator('[data-role="follow-up-due"]').innerText(),/Maintain effect/);
 assert.match(await follow("Maintain effect").innerText(),/Recorded damage: 6, 9/);
 await follow("Maintain effect").getByRole("button",{name:"Resolve follow-up for Ari: Maintain effect after damage"}).click();
 await follow("Maintain effect").getByText(/Recorded damage: 9$/).waitFor();
 assert.match(await follow("Maintain effect").innerText(),/Recorded damage: 9/);
 await follow("Ready action").getByRole("button",{name:"Resolve follow-up for Ari: Ready action when ally moves"}).click();
 await follow("Ready action").waitFor({state:"detached"});
 // A new lower initiative actor should not take a turn this round if the
 // DM schedules them to enter on the following round.
 await runner.getByRole("button",{name:"Add / edit combatants"}).click();
 await setup.locator('[data-action="add-player"]').click();
 await fill(players.last(),"Late ally",15,22);
 await setup.locator('[data-action="preview"]').click();await runner.waitFor();
 assert.match(await title.innerText(),/Turn 1 · Ari/);
 await card("Late ally").getByRole("button",{name:"Manage combatant"}).click();
 await card("Late ally").getByRole("button",{name:"Join next round"}).click();
 assert.match(await card("Late ally").innerText(),/Joins round 2/);
 await p.reload();await runner.waitFor();
 assert.match(await notebook.locator("summary").innerText(),/Second phase.*Phase progress: 4/);
 await notebook.locator("summary").click();
 assert.equal(await notebook.getByLabel("Encounter-wide notes").evaluate(input=>input.value),"Hazard at initiative 20. Track shared progress across phases.");
 await notebook.locator("summary").click();
 assert.match(await card("Ari").locator('[data-role="hp-summary"]').innerText(),/15 \/ 30/);
 assert.match(await card("Opponent").locator('[data-role="hp-summary"]').innerText(),/40 \/ 40 \+3 temp/);
 await card("Opponent").locator('[data-role="hp-summary"]').click();
 await card("Opponent").locator(".bi-hp-adjust input").fill("6");
 await card("Opponent").getByRole("button",{name:"Subtract HP modifier"}).click();
 await p.keyboard.press("Escape");
 assert.equal(await card("Opponent").locator('[data-role="hp-summary"]').innerText(),"37 / 40");
 assert.match(await card("Late ally").innerText(),/Joins round 2/);
 assert.match(await title.locator('[data-role="follow-up-due"]').innerText(),/Maintain effect/);
 await title.locator("details").first().click();
 await follow("Maintain effect").getByText(/Recorded damage: 9$/).waitFor();
 assert.match(await follow("Maintain effect").innerText(),/Recorded damage: 9/);
 await runner.getByRole("button",{name:"Next turn"}).click();
 await p.waitForFunction(()=>document.querySelector(".bi-workspace-title h3")?.textContent.includes("Opponent"));
 await runner.getByRole("button",{name:"Next turn"}).click();
 await p.waitForFunction(()=>document.querySelector(".bi-workspace-title strong")?.textContent.toLowerCase().includes("round 2"));
 assert.ok(!(await card("Late ally").innerText()).includes("Joins round 2"));
 await runner.getByRole("button",{name:"Next turn"}).click();
 await p.waitForFunction(()=>document.querySelector(".bi-workspace-title h3")?.textContent.includes("Late ally"));
 await runner.getByRole("button",{name:"Next turn"}).click();
 await p.waitForFunction(()=>document.querySelector(".bi-workspace-title h3")?.textContent.includes("Opponent"));
 assert.match(await title.locator('[data-role="follow-up-due"]').innerText(),/Resolve delayed effect/);
 // A side/controller change preserves the combatant identity/HP.
 const originalId=await card("Late ally").getAttribute("data-combatant-id");
 await runner.getByRole("button",{name:"Add / edit combatants"}).click();
 const late=players.last(),assignment=late.locator('[data-role="combatant-assignment"]');
 await assignment.locator("summary").click();
 await assignment.getByLabel("Combat side override").fill("Independent");
 await assignment.getByLabel("Acts with controller").selectOption({label:"Ari"});
 await assignment.getByLabel("Acts with controller").selectOption("");
 await setup.locator('[data-action="preview"]').click();await runner.waitFor();
 assert.equal(await card("Late ally").getAttribute("data-combatant-id"),originalId);
 assert.equal(await card("Late ally").getAttribute("data-workspace-side"),"other");
 assert.match(await card("Late ally").locator('[data-role="hp-summary"]').innerText(),/22 \/ 22/);
 await p.reload();await runner.waitFor();
 assert.equal(await card("Late ally").getAttribute("data-workspace-side"),"other");
 // Player-facing mode hides the DM's follow-up queue.
 await runner.getByRole("button",{name:"Hide stats"}).click();
 assert.equal(await title.locator('[data-role="combat-follow-ups"]').isVisible(),false);
 assert.equal(await notebook.isVisible(),false);
 await runner.getByRole("button",{name:"Show stats"}).click();
 for(const width of [1366,800,390,320]){
    await p.setViewportSize({width,height:768});
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 }
 assert.deepEqual(errors,[]);
 console.log("Manual PC health, multiple damage checks, ready trigger, delayed effect, late arrival, reload and responsive layout passed.");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
