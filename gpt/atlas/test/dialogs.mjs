// Extra checks for transient states that cannot be reached by loading a URL.
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";

const port = Number(process.env.PORT || 3000);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
const states = [];
try {
  const desktop = { width: 1440, height: 900 };
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:" + port,
    viewport: { width: 360, height: 800 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", () => errors.push("Page error"));
  async function audit(state) {
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    const violations = result.violations.map((v) => ({
      id: v.id,
      count: v.nodes.length,
      target: v.nodes[0].target,
    }));
    states.push({ state, width, violations });
    if (width > page.viewportSize().width || violations.length)
      errors.push(state);
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Logistics", exact: true }).click();
  await page.getByLabel("Email address").fill("analyst@example.invalid");
  await page
    .getByLabel("Password")
    .fill(
      JSON.parse(readFileSync("tmp/demo-development.json", "utf8")).analyst,
    );
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Command center" }).waitFor();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await audit("Mobile menu");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search records").fill("W08");
  await audit("Record finder");
  await page.keyboard.press("Enter");
  await page.locator("dialog.record-drawer").waitFor();
  await audit("Record drawer");
  await page.keyboard.press("Escape");
  await page.setViewportSize(desktop);
  await page.goto("/browse");
  await page.getByText("Import CSV").click();
  await page.getByText("20 warehouses", { exact: true }).click();
  await page.getByLabel("stock_cartons").selectOption("inventory");
  const sample = page.getByRole("region", { name: "Source data preview" });
  await sample.focus();
  for (const [key, axis] of [
    ["ArrowRight", "scrollLeft"],
    ["ArrowDown", "scrollTop"],
  ]) {
    await page.keyboard.press(key);
    await page.waitForFunction(({ el, axis }) => el[axis] > 0, {
      el: await sample.elementHandle(),
      axis,
    });
  }
  await audit("CSV preview");
  await page.keyboard.press("Escape");
  await page.getByText("Prepare report").click();
  await audit("Publication review");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Light mode" }).click();
  await audit("Light inventory");
  await page.goto("/home");
  await page.getByRole("heading", { name: "Command center" }).waitFor();
  await audit("Light command center");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("heading", { name: "Choose your interface" }).waitFor();
  console.log(
    JSON.stringify({ engine: browser.version(), states, errors }, null, 2),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
