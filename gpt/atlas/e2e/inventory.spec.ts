import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";

async function login(page: Page, role: string) {
  await page.goto("/");
  await page.getByLabel("Email address").fill(role + "@example.invalid");
  await page
    .getByLabel("Password")
    .fill(JSON.parse(readFileSync("tmp/demo-test.json", "utf8"))[role]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("2,100", { exact: true })).toBeVisible();
}
async function sandbox(page: Page) {
  await page
    .getByLabel("Workspace", { exact: true })
    .selectOption({ label: "Sandbox" });
  await expect(
    page.getByLabel("Workspace", { exact: true }).locator("option:checked"),
  ).toHaveText("Sandbox");
  await expect(
    page.getByRole("heading", { name: "Warehouse inventory" }),
  ).toBeVisible();
}
test("01, 02, 03, 06, 07 • import, inspect, publish and compare two readers", async ({
  page,
  browser,
}) => {
  await login(page, "analyst");
  await sandbox(page);
  await expect(page.getByText("No warehouses yet")).toBeVisible();
  await page.getByText("Import CSV").click();
  await page.getByText("20 warehouses", { exact: true }).click();
  await page.getByLabel("stock_cartons").selectOption("inventory");
  await page.getByText("Publish import").click();
  await expect(page.getByText(/20 added.*1 warning/)).toBeVisible();
  await page.getByText("View inventory").click();
  await page.getByLabel("Minimum cartons").fill("150");
  await page.getByLabel("Save live filter").click();
  await page.getByLabel("Filter name").fill("Reserve stock");
  await page.getByText("Save filter", { exact: true }).click();
  await expect(page.getByLabel("Saved filters")).toBeVisible();
  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByPlaceholder("Search warehouses").fill("W01");
  await page.getByText("Depot 01", { exact: false }).first().click();
  await expect(page.getByText(/Source evidence.*row 2/)).toBeVisible();
  await page.getByText(/S01.*transfer/).click();
  await expect(page.getByText(/I03.*invoice/)).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("link", { name: "Graph" }).first().click();
  await page.getByText("Expand shipment").click();
  await expect(page.locator(".canvas canvas").first()).toBeVisible();
  await expect(page.getByText(/I03.*invoice/)).toBeVisible();
  await page.getByRole("link", { name: "Map" }).first().click();
  await expect(page.getByText(/18 plotted/)).toBeVisible();
  await expect(page.locator('.canvas[data-ready="true"]')).toBeVisible({
    timeout: 12000,
  });
  await expect(page.locator(".pin")).toHaveCount(18);
  await page.getByText("Publish report").click();
  await page.getByText("Publish snapshot").click();
  await expect(page.getByRole("dialog")).toContainText("2,100 cartons");
  await expect(page).toHaveURL(/\/documents\/[a-f0-9-]+$/);
  const report = new URL(page.url()).pathname;
  const download = page.waitForEvent("download", { timeout: 7000 });
  await page.getByText("Download PDF").click();
  expect(
    readFileSync(await (await download).path())
      .subarray(0, 5)
      .toString(),
  ).toBe("%PDF-");
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("link", { name: "Inventory" }).click();
  await page.getByText("Import CSV").click();
  await page.getByText("Add W21").click();
  await page.getByText("Publish import").click();
  await page.getByText("View inventory").click();
  await expect(page.getByText("2,310", { exact: true })).toBeVisible();
  await page
    .getByLabel("Saved filters")
    .selectOption({ label: "Reserve stock" });
  await expect(page.getByText(/7 warehouses.*1,260 cartons/)).toBeVisible();
  const reader = await browser.newPage();
  await login(reader, "reader");
  await sandbox(reader);
  await expect(reader.getByText("2,310", { exact: true })).toBeVisible();
  await expect(reader.getByText("Import CSV")).toHaveCount(0);
  await reader.getByText("Depot 01", { exact: false }).first().click();
  await reader.getByText(/S01.*transfer/).click();
  await expect(reader.getByText(/I02.*invoice/)).toBeVisible();
  await expect(reader.getByText(/I03.*invoice/)).toHaveCount(0);
  await reader.goto(report);
  await expect(reader.getByRole("dialog")).toContainText(
    "20 warehouses · 2,100 cartons",
  );
  await expect(reader.getByText("Download PDF")).toHaveCount(0);
  await reader.close();
  const steward = await browser.newPage();
  await login(steward, "steward");
  await sandbox(steward);
  await steward.getByText("Depot 01", { exact: false }).first().click();
  await steward.getByText("Correct stock count").click();
  await steward.getByLabel("Cartons", { exact: true }).fill("12");
  await steward.getByLabel("Correction reason").fill("Signed count");
  await steward.getByText("Record correction").click();
  await expect(steward.getByText("Count history (2)")).toBeVisible();
  await steward.getByText("Count history (2)").click();
  await expect(steward.getByText(/Signed count/)).toBeVisible();
  await steward.goto(report);
  await expect(steward.getByRole("dialog")).toContainText(
    "20 warehouses · 2,100 cartons",
  );
  await steward.close();
});
test("Keyboard and responsive inventory", async ({ page }) => {
  await login(page, "reader");
  await page.keyboard.press("Control+k");
  await expect(page.getByPlaceholder("Search warehouses")).toBeFocused();
  for (const width of [360, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(results.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
});

test("Coordinate table remains available without WebGL", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (type: string, ...args: unknown[]) {
        if (type.startsWith("webgl")) return null;
        return Reflect.apply(original, this, [type, ...args]);
      },
    });
  });
  await login(page, "reader");
  await page.getByRole("link", { name: "Map" }).first().click();
  await expect(page.getByText(/WebGL unavailable/)).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(20);
  await expect(page.getByText("Unplotted", { exact: true })).toHaveCount(2);
});
