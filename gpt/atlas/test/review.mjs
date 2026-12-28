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
    for (const width of [1440, 1024, 768, 360]) {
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
  await button("Police").click();
  await page.getByLabel("Email address").fill("analyst@example.invalid");
  await page
    .getByLabel("Password")
    .fill(
      JSON.parse(readFileSync("tmp/demo-development.json", "utf8")).analyst,
    );
  await button("Sign in").click();
  for (const [portal, record] of [
    ["Police", "Community centre access request"],
    ["CID", "Archive reconciliation"],
    ["Defence", "Backup generator · 01"],
  ]) {
    if (portal !== "Police")
      await page
        .getByLabel("Workspace", { exact: true })
        .selectOption({ label: portal });
    await page
      .getByRole("heading", {
        name: {
          Police: "Incident desk",
          CID: "Case files",
          Defence: "Equipment readiness",
        }[portal],
        exact: true,
      })
      .waitFor();
    await button("Record review").click();
    const select = page.getByLabel("Focus record", { exact: true });
    const value = await select
      .locator("option")
      .filter({ hasText: record })
      .first()
      .getAttribute("value");
    await select.selectOption(value);
    await page.locator(".rv-root").filter({ hasText: record }).waitFor();
    await inspect("graph-" + portal);
    await button("Inspect source").click();
    await page.locator(".cp-source").waitFor();
    await page.keyboard.press("Escape");
    if (portal === "Defence") {
      const find = page.getByLabel("Find connections");
      await find.fill("Backup generator · 04");
      assert.equal(await page.locator(".rv-node:not(.rv-root)").count(), 1);
      await find.clear();
      await page.getByLabel("Relationship type").selectOption("Record");
      await button("Follow record").click();
      await button("Back one record").click();
      await page.locator(".rv-root").filter({ hasText: record }).waitFor();
    }
    await button("Timeline").click();
    await page.getByLabel("Time order").selectOption("asc");
    await page.locator(".rv-event").first().waitFor();
    if (portal === "CID") await inspect("record-timeline");
    await page.locator(".rv-event").first().click();
    await page.locator(".cp-source").waitFor();
    await page.keyboard.press("Escape");
    if (portal === "CID") {
      await page.getByLabel("Search timeline").fill("register exhibit");
      await button("Find events").click();
      await page.getByText("1 event", { exact: true }).waitFor();
      assert.equal(await page.locator(".rv-event").count(), 1);
      await button("Compare").click();
      await button("Since registration").click();
      await page
        .locator(".rv-change")
        .filter({ hasText: "ARC-014" })
        .first()
        .waitFor();
      await inspect("compare-custody");
      await page.locator(".rv-pair button").first().click();
      await page.locator(".cp-source").waitFor();
      await page.keyboard.press("Escape");
    }
    await button("Hypotheses").click();
    await page.getByLabel("E1 against H1").selectOption("Conflicts");
    await page.getByLabel("E1 against H2").selectOption("Supports");
    await page
      .getByLabel("Reason for E1")
      .fill(
        "Training comparison. Check the original entry before drawing conclusions.",
      );
    await page.locator(".hx-readout strong", { hasText: "H2" }).waitFor();
    await inspect("hypotheses-" + portal);
    await page.getByRole("button", { name: /Without E1/ }).click();
    await page
      .locator(".hx-readout strong", { hasText: "Awaiting evidence" })
      .waitFor();
    await button("Choose sources").click();
    await page.locator(".hx-source").first().waitFor();
    await button("Close sources").click();
    await button("Report").click();
    assert(await button("Save report").isDisabled());
    if (portal === "Defence") await inspect("service-report");
    await page.getByLabel(/I reviewed this report/).check();
    assert(await button("Save report").isEnabled());
    await page.getByLabel("Reviewer note").fill("Local draft");
    assert(await button("Save report").isDisabled());
  }
  await button("Sign out").click();
  console.log(
    JSON.stringify({ engine: browser.version(), results, errors }, null, 2),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
