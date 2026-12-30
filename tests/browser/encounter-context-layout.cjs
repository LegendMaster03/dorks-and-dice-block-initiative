const {createRequire}=require("node:module"),path=require("node:path"),assert=require("node:assert/strict");
const {chromium}=createRequire(path.resolve(__dirname,"../../src/BlockInitiative.Web/Client/package.json"))("playwright");
const base=process.env.BLOCK_INITIATIVE_TEST_URL||"http://127.0.0.1:5198/";
assert.ok(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname));
(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"],...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{})});
 const p=await browser.newPage({viewport:{width:1366,height:768}});p.setDefaultTimeout(15000);
 const errors=[];p.on("pageerror",e=>errors.push(e.message));
 const context={toolSlug:"block-initiative",siteMode:"dorks-and-dice",apiBaseUrl:"/mock",user:{id:"qa-user",displayName:"QA DM"}};
 const campaign={id:"qa-campaign",name:"QA Campaign",role:"DM"};
 const details={campaignId:campaign.id,name:campaign.name,requestingUserRoles:["DM"],members:[{userId:"qa-user",roles:["DM"]}],characters:[{characterId:"qa-character",ownerUserId:"qa-user",name:"QA adventurer"}]};
 await p.route(base,r=>r.fulfill({contentType:"text/html",body:'<!doctype html><html><head><style>html{--bs-body-bg:white;--bs-body-color:#222}html[data-bs-theme="dark"]{--bs-body-bg:#24272a;--bs-body-color:#e0e2e4}</style></head><body><main id="tool-root" data-tool-context-url="/mock-context"></main><script type="module" src="/app.js"></script></body></html>'}));
 await p.route("**/mock-context",r=>r.fulfill({json:context}));
 await p.route("**/mock/campaigns",r=>r.fulfill({json:[campaign]}));
 await p.route("**/mock/campaigns/qa-campaign/context",r=>r.fulfill({json:details}));
 await p.route("**/mock/upstream/api/**",r=>r.continue({url:r.request().url().replace("/mock/upstream","")}));
 await p.route("**/tool-host/registrations/rules-core/api/upstream/**",r=>{
  const u=new URL(r.request().url());
  if(u.pathname.endsWith("/rulesets"))return r.fulfill({json:{rulesets:["first-party-001","dnd-5e","dnd-5-5e"].map(id=>({id,capabilities:{read:true}}))}});
  return r.fulfill({json:{rulesetId:"dnd-5e",fingerprint:"a".repeat(64),rules:[],total:0}});
 });
 await p.goto(base);
 const setup=p.locator('[data-role="setup"]'), panel=setup.locator('[data-role="encounter-context"]'),body=panel.locator("[data-role='encounter-context-body']");
 await panel.waitFor();
 await p.waitForFunction(()=>document.getElementById("tool-root")?.dataset.campaignCatalogState==="ready");
 const change=panel.getByRole("button",{name:"Change",exact:true}),done=panel.getByRole("button",{name:"Done",exact:true});
 assert.equal(await body.isVisible(),false);
 assert.match(await panel.innerText(),/Campaign: Manual encounter/);
 assert.match(await panel.innerText(),/Source: Dorks & Dice/);
 const intro=setup.locator("[data-role='setup-intro']");
 const region=await panel.boundingBox(),introBox=await intro.boundingBox();
 assert.ok(region.y+region.height<=introBox.y,"Context is above the roster/build controls");
 assert.equal(await setup.locator(".bi-sides [data-role='statblock-source-control']").count(),0);
 await change.press("Enter");
 assert.equal(await panel.getByRole("button",{name:"Done",exact:true}).getAttribute("aria-expanded"),"true");
 const campaignPicker=body.getByLabel("Campaign",{exact:true}),source=body.getByLabel("Monster statblock source",{exact:true});
 await campaignPicker.selectOption(campaign.id);
 await body.getByRole("button",{name:"Add campaign characters",exact:true}).waitFor();
 await p.waitForFunction(()=>!document.querySelector("[data-action='import-campaign-characters']")?.disabled);
 await body.getByRole("button",{name:"Add campaign characters",exact:true}).click();
 await body.getByRole("button",{name:"Add campaign characters",exact:true}).click();
 assert.equal(await setup.locator('input[data-field="name"]').evaluateAll(es=>es.filter(e=>e.value==="QA adventurer").length),1);
 await source.selectOption("dnd-5e");
 await p.waitForFunction(()=>document.querySelector("[data-role='context-source-summary']")?.textContent.includes("D&D 5e"));
 await done.click();
 assert.match(await panel.innerText(),/QA Campaign \(DM\)/);
 assert.match(await panel.innerText(),/D&D 5e \(SRD 5.1\)/);
 assert.equal(await body.isVisible(),false);
 assert.equal(await setup.locator(".bi-sides").isVisible(),true);
 // Reopen at different sizes/themes. Controls and labels must fit and the
 // roster must never slide underneath context or the preview.
 for(const theme of ["light","dark"]){
  await p.evaluate(theme=>document.documentElement.dataset.bsTheme=theme,theme);
  for(const width of [1366,1024,800,390,320]){
    await p.setViewportSize({width,height:768});
    await change.click();
    const bounds=await p.evaluate(()=>{
      const panel=document.querySelector("[data-role='encounter-context']"),intro=document.querySelector("[data-role='setup-intro']"),order=document.querySelector("[data-role='setup-order-preview']");
      const pr=panel.getBoundingClientRect(),ir=intro.getBoundingClientRect(),or=order.getBoundingClientRect();
      return {w:document.documentElement.scrollWidth,viewport:innerWidth,top:pr.top,bottom:pr.bottom,intro:ir.top,order:or.top,overflow:[...panel.querySelectorAll("select,button")].filter(el=>el.getBoundingClientRect().width>panel.clientWidth).length};
    });
    assert.equal(bounds.w,bounds.viewport,theme+" "+width+" horizontal overflow");
    assert.equal(bounds.overflow,0);
    assert.ok(bounds.bottom<=bounds.intro+1,theme+" "+width+" roster is after context");
    assert.ok(bounds.bottom<=bounds.order+1,theme+" "+width+" preview does not overlap context");
    await done.click();
  }
 }
 await p.setViewportSize({width:1366,height:768});await p.evaluate(()=>document.documentElement.dataset.bsTheme="light");
 if(process.env.QA_SCREENSHOT_DIR){await p.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,"context-collapsed.png")});await change.click();await p.screenshot({path:path.join(process.env.QA_SCREENSHOT_DIR,"context-expanded.png")});await done.click();}
 assert.deepEqual(errors,[]);
 console.log("Top campaign/source context, explicit import/deduplication, collapsed selection summary, light/dark, 320–1366px passed.");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
