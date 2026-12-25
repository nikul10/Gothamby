import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";

// Local development only. Never send demo credentials to a remote origin.
const port = Number(process.env.PORT || 3000);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
const measures = [];
const failures = [];
try {
  const desktop = { width: 1440, height: 900 };
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:" + port,
    viewport: desktop,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", () => failures.push("Unhandled application error"));
  await page.goto("/");
  await page.getByRole("button", { name: "Logistics", exact: true }).click();
  await page.getByLabel("Email address").fill("steward@example.invalid");
  await page
    .getByLabel("Password")
    .fill(
      JSON.parse(readFileSync("tmp/demo-development.json", "utf8")).steward,
    );
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Command center" }).waitFor();
  const links = await page
    .locator("aside nav a")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("href")));
  assert(links.includes("/catalog") && links.includes("/resolve"));
  for (const path of links) {
    await page.setViewportSize(desktop);
    const response = await page.goto(path);
    await page.locator("main h1,main h2").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    await page.setViewportSize({ width: 360, height: 800 });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    const violations = result.violations.map((v) => ({
      id: v.id,
      count: v.nodes.length,
      target: v.nodes[0].target,
    }));
    const status = response.status();
    measures.push({ path, status, width, violations });
    if (width > 360 || violations.length || status !== 200) failures.push(path);
  }
  console.log(
    JSON.stringify(
      { engine: browser.version(), role: "steward", measures, failures },
      null,
      2,
    ),
  );
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
