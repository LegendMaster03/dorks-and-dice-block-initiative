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
const base = process.env.BLOCK_INITIATIVE_TEST_URL || "http://127.0.0.1:5198/";
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname))
  throw new Error("Only a disposable local server is supported.");
const output = require("node:fs").mkdtempSync(
  require("node:path").join(
    require("node:os").tmpdir(),
    "block-initiative-browser-",
  ),
);
(async () => {
  let browser = await chromium.launch({
    ...(process.env.CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
      : {}),
    headless: true,
    args: ["--no-sandbox"],
  });
  let p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  let errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto(base);
  await p.waitForSelector("[data-mode-choice]");
  const setup = p.locator('[data-role="setup"]');
  const pc = () => setup.locator('.bi-entry[data-alliance="players"]');
  const enemy = () => setup.locator('.bi-entry[data-alliance="enemies"]');
  await setup.locator('[data-action="add-player"]').click();
  await setup.locator('[data-action="add-player"]').click();
  await setup.locator('[data-action="add-member"]').first().click();
  assert.equal(await pc().count(), 3);
  assert.equal(await enemy().count(), 2);
  async function fill(row, name, roll, ac) {
    await row.locator('[data-field="name"]').fill(name);
    await row.locator('[data-field="initiative"]').fill(String(roll));
    await row.locator('[data-role="setup-armor-class"]').fill(String(ac));
  }
  await fill(pc().nth(0), "Mira", 20, 15);
  await fill(pc().nth(1), "Thalen", 18, 13);
  await fill(pc().nth(2), "Iona", 12, 16);
  await fill(enemy().nth(0), "Raider I", 15, 14);
  await fill(enemy().nth(1), "Raider II", 15, 14);
  await enemy().nth(1).locator(".bi-setup-ac-profiles summary").click();
  await enemy()
    .nth(1)
    .locator('[data-role="setup-exposed-touch-armor-class"]')
    .fill("10");
  await enemy().nth(1).locator(".bi-setup-ac-profiles summary").click();
  for (let i = 0; i < 2; i++) {
    let row = enemy().nth(i);
    await row.locator('[data-role="hp-summary"]').click();
    await row.locator('input[data-combat-field="max-hp"]').fill("23");
    await row.locator('input[data-combat-field="max-hp"]').press("Tab");
    await row.locator('[data-field="name"]').click();
  }
  await p
    .locator('[data-role="setup-order-body"] .bi-setup-order-row')
    .first()
    .waitFor();
  await p.waitForFunction(
    () =>
      document.querySelectorAll(
        '[data-role="setup-order-body"] .bi-setup-order-row',
      ).length === 3,
  );
  assert.equal(
    await p
      .locator('[data-role="setup-order-body"] .bi-setup-order-row')
      .count(),
    3,
  );
  await p.screenshot({
    path: path.join(output, "setup-filled.png"),
    fullPage: true,
  });
  await setup.locator('[data-action="preview"]').click();
  let runner = p.locator(".bi-encounter-workspace");
  await runner.waitFor();
  await p.waitForFunction(
    () =>
      document.querySelectorAll(".bi-runner-member[data-combatant-id]")
        .length === 5,
  );
  await p.screenshot({
    path: path.join(output, "runner-initial.png"),
    fullPage: true,
  });

  let card = (name) =>
    runner
      .locator(".bi-runner-member[data-combatant-id]")
      .filter({ has: p.getByText(name, { exact: true }) });
  await runner.getByRole("button", { name: "Inspect Raider II" }).click();
  const inspector = runner.locator('[data-role="combatant-inspector"]');
  assert.match(await inspector.innerText(), /Raider II/);
  assert.match(await inspector.innerText(), /Exposed Touch/);
  assert.match(await inspector.innerText(), /10/);
  await p.screenshot({
    path: path.join(output, "runner-selected.png"),
    fullPage: true,
  });
  let c = card("Raider II");
  await c.getByRole("button", { name: "Add condition to Raider II" }).click();
  await c.locator('[data-role="condition-search"]').fill("Prone");
  await c.getByRole("button", { name: "Add manually", exact: true }).click();
  await p.waitForFunction(() =>
    [
      ...document.querySelectorAll(
        ".bi-card-condition-summary .bi-card-condition-chip",
      ),
    ].some((e) => e.textContent.includes("Prone")),
  );
  assert.match(await inspector.innerText(), /Prone/);
  await p.keyboard.press("Escape");
  await c.locator('[data-role="hp-summary"]').click();
  await c.locator(".bi-hp-adjust input").fill("5");
  await c.getByRole("button", { name: "Subtract HP modifier" }).click();
  await p.waitForFunction(() =>
    [...document.querySelectorAll(".bi-runner-member[data-combatant-id]")].some(
      (e) =>
        e.innerText.includes("Raider II") &&
        e
          .querySelector('[data-role="hp-summary"]')
          ?.textContent.includes("18 / 23"),
    ),
  );
  await p.keyboard.press("Escape");
  assert.match(
    await c.locator('[data-role="hp-summary"]').innerText(),
    /18 \/ 23/,
  );
  let names = () =>
    runner
      .locator(
        ".bi-runner-member[data-combatant-id] .bi-runner-member-identity > strong",
      )
      .allTextContents();
  assert.deepEqual(await names(), [
    "Mira",
    "Thalen",
    "Raider I",
    "Raider II",
    "Iona",
  ]);
  await p.evaluate(() => window.scrollTo(0, 0));
  let drag = await runner
    .getByRole("button", { name: "Reorder Iona" })
    .boundingBox();
  let target = await card("Raider I").boundingBox();
  await p.mouse.move(drag.x + drag.width / 2, drag.y + drag.height / 2);
  await p.mouse.down();
  await p.mouse.move(target.x + 50, target.y + 3, { steps: 12 });
  await p.locator(".bi-drop-indicator").waitFor();
  await p.mouse.up();
  await p.waitForFunction(
    () =>
      [
        ...document.querySelectorAll(
          ".bi-runner-member[data-combatant-id] .bi-runner-member-identity > strong",
        ),
      ]
        .map((e) => e.textContent)
        .join(",") === "Mira,Thalen,Iona,Raider I,Raider II",
  );
  assert.equal(await runner.locator("[data-runner-block]").count(), 2);
  await runner.getByRole("button", { name: "Undo reorder" }).click();
  await p.waitForFunction(
    () =>
      [
        ...document.querySelectorAll(
          ".bi-runner-member[data-combatant-id] .bi-runner-member-identity > strong",
        ),
      ]
        .map((e) => e.textContent)
        .join(",") === "Mira,Thalen,Raider I,Raider II,Iona",
  );
  let handle = runner.getByRole("button", { name: "Reorder Iona" });
  await handle.focus();
  await p.keyboard.press("ArrowUp");
  await p.waitForFunction(
    () =>
      [
        ...document.querySelectorAll(
          ".bi-runner-member[data-combatant-id] .bi-runner-member-identity > strong",
        ),
      ]
        .map((e) => e.textContent)
        .join(",") === "Mira,Thalen,Raider I,Iona,Raider II",
  );
  await runner.getByRole("button", { name: "Undo reorder" }).click();
  await p.waitForFunction(
    () =>
      [
        ...document.querySelectorAll(
          ".bi-runner-member[data-combatant-id] .bi-runner-member-identity > strong",
        ),
      ]
        .map((e) => e.textContent)
        .join(",") === "Mira,Thalen,Raider I,Raider II,Iona",
  );
  assert.match(
    await card("Raider II").locator('[data-role="hp-summary"]').innerText(),
    /18 \/ 23/,
  );
  await runner.locator('[data-action="next-turn"]').click();
  await p.waitForFunction(() =>
    document
      .querySelector(".bi-workspace-title h3")
      ?.textContent.includes("Block 2"),
  );
  await runner.getByRole("button", { name: "Inspect Raider II" }).click();
  await p.screenshot({
    path: path.join(output, "runner-active-enemy.png"),
    fullPage: true,
  });
  await p.reload();
  await p.waitForSelector(".bi-encounter-workspace");
  await p.waitForFunction(() =>
    document
      .querySelector(".bi-workspace-title h3")
      ?.textContent.includes("Block 2"),
  );
  assert.match(
    await card("Raider II").locator('[data-role="hp-summary"]').innerText(),
    /18 \/ 23/,
  );
  assert.match(
    await card("Raider II").locator(".bi-card-condition-summary").innerText(),
    /Prone/,
  );
  await runner.getByRole("button", { name: "Hide stats" }).click();
  await p.waitForFunction(
    () =>
      getComputedStyle(
        document.querySelector('[data-role="combatant-inspector"]'),
      ).display === "none",
  );
  assert.equal(
    await card("Raider II")
      .getByRole("button", { name: "Add condition to Raider II" })
      .isVisible(),
    false,
  );
  await runner.getByRole("button", { name: "Show stats" }).click();
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.setViewportSize({ width: 390, height: 844 });
  console.log(
    "mobile runner width",
    await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]),
  );
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await p.screenshot({
    path: path.join(output, "runner-mobile.png"),
    fullPage: true,
  });
  await runner.locator('[data-action="edit-running-encounter"]').click();
  await setup.locator('[data-mode-choice="standard"]').click();
  await p.waitForFunction(
    () =>
      document.querySelectorAll(
        '[data-role="setup-order-body"] .bi-setup-order-row',
      ).length === 5,
  );
  await p.screenshot({
    path: path.join(output, "setup-mobile.png"),
    fullPage: true,
  });
  console.log(
    "mobile setup width",
    await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]),
  );
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await setup.locator('[data-action="preview"]').click();
  await p.waitForSelector(".bi-standard-workspace");
  assert.equal(
    await runner.locator(".bi-runner-member[data-combatant-id]").count(),
    5,
  );
  assert.equal(
    await runner.locator('[data-action="next-turn"]').innerText(),
    "Next turn",
  );
  await p.setViewportSize({ width: 1440, height: 1000 });
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({
    path: path.join(output, "runner-standard.png"),
    fullPage: true,
  });
  await p.evaluate(() => {
    document.documentElement.dataset.bsTheme = "dark";
    document.documentElement.style.setProperty("--bs-body-bg", "#1a2026");
    document.documentElement.style.setProperty("--bs-body-color", "#e7e9e8");
    document.documentElement.style.setProperty(
      "--bs-secondary-color",
      "#9ba8ac",
    );
    document.body.style.background = "#111519";
    document.body.style.color = "#e7e9e8";
  });
  await p.screenshot({
    path: path.join(output, "runner-dark.png"),
    fullPage: true,
  });
  console.log("errors", errors);
  assert.deepEqual(errors, []);
  console.log(
    "Live encounter preview, mode switch, HP, reorder/undo, round advancement, selected details and reload passed",
  );
  console.log("Screenshots:", output);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
