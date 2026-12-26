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
  for (const portal of ["Police", "CID", "Defence"]) {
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
    await button("Briefing studio").click();
    await button("New briefing").click();
    await page
      .getByLabel("Audience text")
      .fill(
        "Review open work and confirm which handovers need a response before the next shift.",
      );
    await page
      .getByLabel(/Speaker notes/)
      .fill("Check the timing with the next desk.");
    await button("Statement").click();
    await page.getByLabel("Slide heading").fill("Questions for the next shift");
    await button("Move earlier").click();
    await button("Move later").click();
    await page.getByRole("button", { name: "1 · Shift overview" }).click();
    await inspect("studio-" + portal);
    await button("Audience preview").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText(/Review open work/).waitFor();
    assert.equal(await dialog.getByText(/Check the timing/).count(), 0);
    await button("Next slide").click();
    await dialog.getByText("Questions for the next shift").waitFor();
    await page.keyboard.press("Escape");
    await button("Cancel edit").click();
    await page.getByLabel("Library view").selectOption("history");
    await page.getByLabel("Search briefings").fill("training");
    await button("Search").click();
    await button("Action tracker").click();
    await page.locator(".ba-stats").waitFor();
    await page.getByRole("button", { name: /Due in 24h/ }).click();
    await page.getByLabel("Search actions").fill("Shift");
    await button("Find actions").click();
    await page.getByRole("heading", { name: /Due in 24h · [0-9]+/ }).waitFor();
    await inspect("actions-" + portal);
    await button("After-action review").click();
    await page.getByLabel("Review window").selectOption("14");
    await page.getByText(/14 days ending/).waitFor();
    await page.getByRole("button", { name: /^Overdue/ }).click();
    await page.getByLabel("Results period").selectOption("previous");
    await page.getByRole("heading", { name: /Overdue · [0-9]+/ }).waitFor();
    assert.equal(await button("Save report").count(), 0);
    await inspect("review-" + portal);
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
  await button("Briefing studio").click();
  await page.getByRole("heading", { name: "Briefings", exact: true }).waitFor();
  assert.equal(await button("New briefing").count(), 0);
  assert.equal(await button("Action tracker").count(), 0);
  await button("Sign out").click();
  console.log(
    JSON.stringify({ engine: browser.version(), results, errors }, null, 2),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
