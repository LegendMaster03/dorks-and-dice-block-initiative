const { createRequire } = require("node:module");
const requireClient = createRequire(
  require("node:path").resolve(
    __dirname,
    "../../src/BlockInitiative.Web/Client/package.json",
  ),
);
const { chromium } = requireClient("playwright");
const path = require("path");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    ...(process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : {}),
    headless: true,
    args: ["--no-sandbox"],
  });
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const base =
    process.env.BLOCK_INITIATIVE_TEST_URL || "http://127.0.0.1:5198/";
  if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname))
    throw new Error("Only a disposable local server is supported.");
  const output = require("node:fs").mkdtempSync(
    require("node:path").join(
      require("node:os").tmpdir(),
      "block-initiative-kaiju-",
    ),
  );
  await p.goto(base);
  await p.waitForSelector("[data-mode-choice]");
  const setup = p.locator('[data-role="setup"]');
  let player = setup.locator('.bi-entry[data-alliance="players"]').first();
  await player.locator('[data-field="name"]').fill("Mira");
  await player.locator('[data-field="initiative"]').fill("20");
  let enemy = setup.locator('.bi-entry[data-alliance="enemies"]').first();
  await enemy.locator('[data-field="name"]').fill("Raider");
  await enemy.locator('[data-field="initiative"]').fill("10");
  // Simulate creation through the legacy-save restoration path.
  await setup.locator("[data-action='add-kaiju']").evaluate(button => button.click());
  let k = setup.locator('.bi-entry:has([data-combat-setup="kaiju"])').first();
  await k.locator('[data-field="name"]').fill("Colossus");
  await k.locator('[data-field="initiative"]').fill("5");
  await k.locator('[data-field="behaviour-phase"]').fill("Awakening");
  await setup.locator('[data-action="preview"]').click();
  let runner = p.locator(".bi-encounter-workspace");
  await runner.waitFor();
  await runner.getByRole("button", { name: "Inspect Colossus" }).click();
  let inspector = runner.locator('[data-role="combatant-inspector"]');
  assert.match(await inspector.innerText(), /Chaos Threshold/);
  assert.match(await inspector.innerText(), /Awakening/);
  assert.equal(await inspector.locator('[data-card-state="kaiju"]').count(), 1);
  await inspector.getByRole("button", { name: "Expand" }).click();
  assert.equal(
    await runner.locator(".bi-inspector-header button").innerText(),
    "Dock",
  );
  await p.screenshot({
    path: path.join(output, "kaiju-expanded.png"),
    fullPage: true,
  });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    1440,
  );
  await inspector.getByRole("button", { name: "Dock" }).click();
  await runner.getByRole("button", { name: "Inspect Mira" }).click();
  assert.equal(await inspector.locator('[data-card-state="kaiju"]').count(), 0);
  await runner.getByRole("button", { name: "Inspect Colossus" }).click();
  assert.equal(await inspector.locator('[data-card-state="kaiju"]').count(), 1);
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await p.screenshot({
    path: path.join(output, "kaiju-mobile.png"),
    fullPage: true,
  });
  assert.deepEqual(errors, []);
  console.log(
    "Kaiju controls remain single-instance, dock/expand and selection passed.",
  );
  console.log("Screenshots:", output);
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
