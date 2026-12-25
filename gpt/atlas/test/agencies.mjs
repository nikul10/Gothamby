// Development training workspaces only. No writes to the agency registers.
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const port = Number(process.env.PORT || 3000);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
const results = [],
  errors = [];
try {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:" + port,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror", () => errors.push("Unhandled application error"));
  const button = (name) => page.getByRole("button", { name, exact: true });
  async function inspect(label) {
    for (const width of label.startsWith("analysis-")
      ? [1440, 1024, 768, 360]
      : [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 810 : 960 });
      await page.evaluate(() => document.fonts.ready);
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      const violations = audit.violations.map((v) => [v.id, v.nodes[0].target]);
      const actual = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      results.push({ label, width, actual, violations });
      if (actual > width || violations.length) errors.push(label);
      if (process.env.ATLAS_CAPTURE === "1")
        await page.screenshot({
          path: "tmp/" + label + width + ".png",
          fullPage: true,
        });
    }
  }
  await page.goto("/");
  await page.getByRole("heading", { name: "Choose your interface" }).waitFor();
  await inspect("interfaces");
  await button("CID").click();
  await page.getByRole("button", { name: /Change interface/ }).click();
  await page.getByRole("heading", { name: "Choose your interface" }).waitFor();
  for (const [portal, heading] of [
    ["Police", "Incident desk"],
    ["CID", "Case files"],
    ["Defence", "Equipment readiness"],
  ]) {
    await button(portal).click();
    await page.getByLabel("Email address").fill("analyst@example.invalid");
    await page
      .getByLabel("Password")
      .fill(
        JSON.parse(readFileSync("tmp/demo-development.json", "utf8")).analyst,
      );
    await button("Sign in").click();
    await page.getByRole("heading", { name: heading }).waitFor();
    await page.getByLabel("Search register").waitFor();
    await inspect(portal);
    await button("Shift brief").click();
    await page.getByRole("heading", { name: "Shift brief" }).waitFor();
    await page.locator(".shift-bars button").nth(23).waitFor();
    await inspect("brief-" + portal);
    await page.getByLabel("Activity window").selectOption("168");
    await page.locator(".shift-bars button").nth(6).waitFor();
    assert.equal(await page.locator(".shift-bars button").count(), 7);
    const column = page.locator(".shift-bars button").last();
    await column.click();
    assert.equal(await column.getAttribute("aria-pressed"), "true");
    await page.locator(".shift-clear").click();
    assert.equal(await column.getAttribute("aria-pressed"), "false");
    if (await page.locator(".shift-action").count()) {
      await page.locator(".shift-action").first().click();
      await page.getByRole("dialog").waitFor();
      await page.keyboard.press("Escape");
    }
    await button("Back to register").click();
    const view = {
      Police: "Desk timing",
      CID: "Custody ledger",
      Defence: "Bay planner",
    }[portal];
    await button(view).click();
    await page.locator(".ins-facts").waitFor();
    if (portal === "CID") await page.locator(".ins-event").first().waitFor();
    await inspect("analysis-" + portal);
    if (portal === "Police") {
      await page.getByLabel("Practice target").selectOption("15");
      await page.getByLabel("Report status").selectOption("Waiting");
      await page.locator(".ins-item").first().click();
    } else if (portal === "CID") {
      await page.getByLabel("Find exhibits").fill("ARC-014");
      await page.getByText("ARC-014", { exact: true }).first().waitFor();
      await button("Open file").click();
    } else {
      await page.getByLabel("Repair bays").selectOption("2");
      await page.getByRole("button", { name: /Family first/ }).click();
      await page
        .getByRole("button", { name: /^Hold / })
        .first()
        .click();
      await page
        .getByRole("button", { name: /^Release / })
        .first()
        .waitFor();
      await button("Reset scenario").click();
      assert.equal(await page.locator(".ins-lane").count(), 3);
      await page.locator(".ins-line button").first().click();
    }
    await page.getByRole("dialog").waitFor();
    await page.keyboard.press("Escape");
    await button("Back to register").click();
    await page.reload();
    await page.getByRole("heading", { name: heading }).waitFor();
    await page.getByLabel("Search register").waitFor();
    if (portal === "Police") {
      await page.getByLabel("Urgent only").check();
      assert((await page.locator(".incident-grid .agency-tile").count()) > 0);
      await button("New incident").click();
      await page.getByLabel("Title").waitFor();
      await page.keyboard.press("Escape");
    }
    if (portal === "CID") {
      await page.getByLabel("Search register").fill("ARC-014");
      await page.locator(".file-line").first().click();
      await page.getByRole("dialog").getByText("Seal · ARC-014").waitFor();
      await page.keyboard.press("Escape");
    }
    if (portal === "Defence") {
      await page.getByLabel("Service priority").selectOption("Transport");
      await page.getByRole("slider").press("Home");
      await page.getByText("0 of 0 hours used", { exact: false }).waitFor();
    }
    await button("Sign out").click();
    await page
      .getByRole("heading", { name: "Choose your interface" })
      .waitFor();
  }
  console.log(
    JSON.stringify({ engine: browser.version(), results, errors }, null, 2),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
