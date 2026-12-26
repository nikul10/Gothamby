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
    await button(portal === "CID" ? "Shift brief" : "Alerts").click();
    await button("Handovers").click();
    await button("New handover").click();
    await page.getByLabel("Find handover alerts").fill(record);
    await button("Search alerts").click();
    const card = page
      .locator(".ho-row button[aria-pressed]")
      .filter({ hasText: record })
      .first();
    await card.click();
    await page.getByLabel("Receiving colleague").selectOption({ index: 1 });
    await page
      .getByLabel("Shift notes")
      .fill("Check the open items and confirm the next review time.");
    const ack = page.getByLabel(/I checked the notes/);
    assert(await button("Send handover").isDisabled());
    await ack.check();
    await page.getByLabel("Acknowledgement window").selectOption("4");
    assert(await button("Send handover").isDisabled());
    await ack.check();
    assert(await button("Send handover").isEnabled());
    await page
      .getByLabel("Shift notes")
      .fill("Confirm the next review time with the incoming shift.");
    assert(await button("Send handover").isDisabled());
    await inspect("handover-" + portal);
    await page.locator(".ho-row button[aria-label^='Inspect']").first().click();
    await page.locator(".cp-source").waitFor();
    await page.keyboard.press("Escape");
    await button("Clear selection").click();
    await button("Cancel").click();
    await page.setViewportSize({ width: 1440, height: 960 });
  }
  await button("Sign out").click();
  await button("CID").click();
  await page.getByLabel("Email address").fill("reader@example.invalid");
  await page
    .getByLabel("Password")
    .fill(JSON.parse(readFileSync("tmp/demo-development.json", "utf8")).reader);
  await button("Sign in").click();
  await button("Alerts").click();
  await button("Handovers").click();
  await page.getByText(/All briefs · [0-9]+/).waitFor();
  assert.equal(await button("New handover").count(), 0);
  await button("Sign out").click();
  console.log(
    JSON.stringify({ engine: browser.version(), results, errors }, null, 2),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
