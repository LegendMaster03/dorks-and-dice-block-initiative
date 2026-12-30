const {createRequire} = require("node:module");
const path = require("node:path"), assert = require("node:assert/strict");
const {chromium} = createRequire(path.resolve(__dirname, "../../src/BlockInitiative.Web/Client/package.json"))("playwright");
const base = process.env.BLOCK_INITIATIVE_TEST_URL || "http://127.0.0.1:5198/";
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname));
(async () => {
    const browser = await chromium.launch({headless:true,args:["--no-sandbox"],
        ...(process.env.CHROMIUM_EXECUTABLE_PATH ? {executablePath:process.env.CHROMIUM_EXECUTABLE_PATH} : {})});
    try {
        const page = await browser.newPage({viewport:{width:1280,height:720}});
        page.setDefaultTimeout(15000);
        // Include transient focus during reconstruction, not only final focus.
        await page.addInitScript(() => {
            history.scrollRestoration = "manual";
            window.rosterFocusEvents = [];
            document.addEventListener("focusin", event => {
                if (event.target.closest(".bi-entry, .bi-tactical-group, .bi-other-side"))
                    window.rosterFocusEvents.push(event.target.outerHTML.slice(0,160));
            });
        });
        await page.goto(base);
        const setup = page.locator("[data-role='setup']");
        const enemy = setup.locator(".bi-entry[data-alliance='enemies']");
        await enemy.first().waitFor();
        assert.equal(await page.getByRole("heading", {name:"Initiative Tracker",level:1}).count(), 1);
        assert.match(await page.locator("#tool-root > section > header").innerText(), /standard or block initiative/);
        await setup.locator("[data-role='encounter-context']").waitFor({state:"attached"});
        assert.deepEqual(await page.evaluate(() => window.rosterFocusEvents), []);
        assert.equal(await page.evaluate(() => scrollY), 0);
        await setup.locator(".bi-entry[data-alliance='players'] [data-field='name']").first().fill("QA player");
        await enemy.first().locator("[data-field='name']").fill("QA enemy");
        await setup.locator("[data-action='add-member']").first().click();
        assert.equal(await enemy.last().locator("[data-field='name']").evaluate(el => el === document.activeElement), true);
        await enemy.last().locator("[data-field='name']").fill("QA second enemy");
        await setup.locator("[data-action='add-other']").click();
        await setup.locator("[data-role='side-name']").fill("QA neutral side");
        await setup.locator(".bi-other-side [data-field='name']").first().fill("QA neutral");
        await page.getByText("Encounter saved in this browser.", {exact:false}).waitFor();
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.reload();
        await page.getByText("Saved encounter restored.", {exact:false}).waitFor();
        assert.deepEqual(await page.evaluate(() => window.rosterFocusEvents), [], "Restoration must not focus roster inputs");
        assert.equal(await page.evaluate(() => scrollY), 0, "Restoration must not scroll to the roster");
        assert.equal(await enemy.count(), 2);
        assert.equal(await enemy.first().locator("[data-field='name']").inputValue(), "QA enemy");
        assert.equal(await enemy.last().locator("[data-field='name']").inputValue(), "QA second enemy");
        assert.equal(await setup.locator(".bi-other-side [data-field='name']").first().inputValue(), "QA neutral");
        await setup.locator("[data-action='add-member']").first().click();
        assert.equal(await enemy.last().locator("[data-field='name']").evaluate(el => el === document.activeElement), true);
        await setup.locator("[data-role='enemy-method']").selectOption("individual");
        await setup.locator("[data-action='add-group']").click();
        assert.equal(await enemy.last().locator("[data-field='name']").evaluate(el => el === document.activeElement), true);
        console.log("Fresh and saved setup loads preserve focus and scroll; explicit grouped and individual adds focus.");
    } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exit(1)});
