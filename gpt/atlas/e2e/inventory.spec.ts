import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { checkExchange } from "../test/contracts.mjs";

// Exercise the documented JSON envelopes with an authenticated client.
// Never print an exchange body. Session tokens stay in the browser test.
async function checkContracts(page: Page) {
  const headers: Record<string, string> = {};
  async function exchange(
    template: string,
    data?: Record<string, unknown>,
    path = template,
  ) {
    const result = await page.request.fetch("/api/v1" + path, {
      method: data ? "POST" : "GET",
      headers,
      data,
    });
    expect(result.status(), template).toBe(200);
    const output = await result.json();
    checkExchange(
      data ? "post" : "get",
      template,
      data,
      result.status(),
      output,
    );
    return output;
  }
  const me = await exchange("/me");
  headers["X-Workspace"] = me.workspace;
  headers["X-Access-Epoch"] = String(me.epoch);
  headers["X-CSRF-Token"] = me.csrf;
  const inventory = await exchange("/objects");
  const site = inventory.objects.find(
    (item: { code: string }) => item.code === "W01",
  );
  for (const route of [
    "/objects/{id}",
    "/objects/{id}/links",
    "/objects/{id}/fields",
  ]) {
    await exchange(route, undefined, route.replace("{id}", site.id));
  }
  for (const route of [
    "/briefing",
    "/catalog",
    "/studio",
    "/schema-revisions",
    "/patterns",
    "/mappings",
    "/runs",
    "/assignees",
  ])
    await exchange(route);
  const { csv } = await exchange("/fixture");
  const sample = { csv, mapping: { stock_cartons: "inventory" } };
  await exchange("/imports/preview", sample);
  await exchange("/imports/validate", sample);
  await exchange("/queries", { search: "W01", sort: -1, include_links: true });
  await exchange("/patterns/run", {
    steps: ["out/dispatched", "out/billed"],
    code: "W01",
  });
  await exchange("/intelligence", {
    target: 80,
    view: "shortage",
    cross_region: true,
  });
  await exchange("/lookup", { term: "W01" });
  const { token } = await exchange("/offline", { device: "contract-check" });
  await exchange("/offline", { device: "contract-check", token });
}

// Reuse a real reader session for the final revocation scenario. Session
// cookies stay in this worker's memory and are never written to the project.
let sandboxReader:
  Awaited<ReturnType<BrowserContext["storageState"]>> | undefined;

let showcaseReader: typeof sandboxReader;
let agencyAnalyst: typeof sandboxReader;

async function login(page: Page, role: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Logistics", exact: true }).click();
  await page.getByLabel("Email address").fill(role + "@example.invalid");
  await page
    .getByLabel("Password")
    .fill(JSON.parse(readFileSync("tmp/demo-test.json", "utf8"))[role]);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Command center" }),
  ).toBeVisible();
  await expect(page.getByText("2,100", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Inventory", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Warehouse inventory" }),
  ).toBeVisible();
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
  agencyAnalyst = await page.context().storageState();
  await checkContracts(page);
  await sandbox(page);
  await expect(page.getByText("No warehouses yet")).toBeVisible();
  await page.getByText("Import CSV").click();
  await page.getByText("20 warehouses", { exact: true }).click();
  const preview = page.getByRole("region", { name: "Source data preview" });
  await preview.focus();
  await expect(preview).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => preview.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(0);
  await page.keyboard.press("ArrowDown");
  await expect
    .poll(() => preview.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  const importAudit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(importAudit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual(
    [],
  );
  await page.getByLabel("stock_cartons").selectOption("inventory");
  await page.getByText("Validate all rows").click();
  await expect(page.getByText(/20 new.*1 warnings?/)).toBeVisible();
  await page.getByLabel("Mapping name").fill("Depot counts");
  await page.getByText("Save version").click();
  await expect(page.getByText("Saved Depot counts · v1")).toBeVisible();
  await page.getByLabel("stock_cartons").selectOption("");
  await page
    .getByLabel("Private mappings")
    .selectOption({ label: "Depot counts · v1" });
  await expect(page.getByLabel("stock_cartons")).toHaveValue("inventory");
  await page.getByText("Publish import").click();
  await expect(page.getByText(/20 added.*1 warning/)).toBeVisible();
  await page.getByText("View inventory").click();
  await page.getByLabel("Minimum cartons").fill("150");
  await page.getByLabel("Save live filter").click();
  await page.getByLabel("Filter name").fill("Reserve stock");
  await page.getByLabel(/Share filter criteria/).check();
  await page.getByText("Save filter", { exact: true }).click();
  const shared = await page.getByLabel("Workspace filter link").inputValue();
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
  await page.getByText("Prepare report").click();
  await page.getByText("Submit snapshot for review").click();
  await expect(page.getByText("Awaiting a separate publisher")).toBeVisible();
  await expect(page.getByText("Download PDF")).toHaveCount(0);
  const proposal = new URL(page.url()).pathname;
  const publisher = await browser.newPage();
  await login(publisher, "publisher");
  await sandbox(publisher);
  await publisher.goto("/reports");
  await publisher.getByText(/In review · Revision/).click();
  await expect(publisher).toHaveURL(new RegExp(proposal + "$"));
  await publisher.getByText("Approve snapshot").click();
  await expect(publisher.getByText("Download PDF")).toBeVisible();
  await page.goto(new URL(publisher.url()).pathname);
  await publisher.close();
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
  await reader.goto(shared);
  await expect(reader.getByText(/7 warehouses.*1,260 cartons/)).toBeVisible();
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
  await steward.getByText("Review retention and dependencies").click();
  await expect(steward.getByText("Export requests released")).toBeVisible();
  await expect(
    steward.getByText(/Other warehouses use the same source/),
  ).toBeVisible();
  await steward.getByText("Review retention and dependencies").click();
  await steward.getByText("Correct stock count").click();
  await steward.getByLabel("Cartons", { exact: true }).fill("12");
  await steward.getByLabel("Correction reason").fill("Signed count");
  await steward.getByText("Record correction").click();
  await expect(steward.getByText("Count history (2)")).toBeVisible();
  await steward.getByText("Count history (2)").click();
  await expect(steward.getByText(/12 cartons · Signed count/)).toBeVisible();
  await steward.getByText("Compare historical counts").click();
  await steward.getByRole("button", { name: "Compare counts" }).click();
  await expect(
    steward.getByText("Change from later evidence · 0 cartons"),
  ).toBeVisible();
  await steward.goto(report);
  await expect(steward.getByRole("dialog")).toContainText(
    "20 warehouses · 2,100 cartons",
  );
  await steward.close();
});
test("Keyboard and responsive inventory", async ({ page }) => {
  await login(page, "reader");
  showcaseReader = await page.context().storageState();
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
  await page.getByRole("link", { name: "Command center" }).click();
  await expect(page.getByText("2,100", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Inspect I03/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: /Inspect S01/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".inspector")).toContainText("West transfer");
  await page.keyboard.press("Control+k");
  await expect(page.getByLabel("Search records")).toBeFocused();
  await page.keyboard.type("I03");
  await expect(
    page.getByText("No matching records in this view."),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Inspect S01/ })).toBeFocused();
  await page.keyboard.press("Control+k");
  await page.keyboard.type("W01");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("Depot 01");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 810 });
  await page.reload();
  const skip = page.getByRole("button", { name: "Skip to workspace" });
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  const close = page.getByRole("button", { name: "Close menu" });
  await expect(skip).toBeAttached();
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("region", { name: "Workspace content" }),
  ).toBeFocused();
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("link", { name: "Command center" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(page.getByText("2,100", { exact: true })).toBeVisible();
  for (const width of [1440, 1280, 768, 360]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if ([1440, 360].includes(width)) {
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual(
        [],
      );
    }
  }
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

test("Review, annotate, split and keep document publication separate from its source", async ({
  page,
  browser,
}) => {
  await login(page, "steward");
  await sandbox(page);
  await page.goto("/tools/resolve");
  await page.getByLabel("Decision").selectOption("approve");
  await page.getByLabel("Review reason").fill("Synthetic identifier check");
  await page.getByText("Record review").click();
  await page.getByLabel("Combined note").fill("Confirm after split");
  await page.getByText("Add group note").click();
  await expect(page.getByText("Confirm after split")).toBeVisible();
  await page.getByLabel("Restore both records").selectOption({ index: 1 });
  await page.getByText("Split group").click();
  await expect(page.getByText(/Combined edits assigned to W07/)).toBeVisible();
  // Two independently keyed review commands racing on the same base revision.
  const me = await (await page.request.get("/api/v1/me")).json();
  const headers = { "X-Workspace": me.workspace, "X-CSRF-Token": me.csrf };
  const objects = await (
    await page.request.get("/api/v1/objects", { headers })
  ).json();
  const findId = (code: string) =>
    objects.objects.find((o: { code: string }) => o.code === code).id;
  const results = await Promise.all(
    [1, 2].map((i) =>
      page.request.post("/api/v1/resolutions", {
        headers: {
          ...headers,
          "If-Match": JSON.stringify(String(objects.watermark)),
          "Idempotency-Key": "review-" + i + "-" + Date.now(),
        },
        data: {
          decision: "reject",
          primary: findId("W07"),
          secondary: findId("W17"),
          reason: "Concurrent review " + i,
        },
      }),
    ),
  );
  expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
  await page.goto("/catalog");
  await page.getByLabel("Field or link key").fill("capacity");
  await page
    .getByLabel("Property type", { exact: true })
    .selectOption("integer");
  await page.getByLabel("Units for numeric fields").fill("cartons");
  await page.getByText("Preview impact").click();
  await expect(page.getByText(/21 existing records affected/)).toBeVisible();
  await page.getByText("Publish revision").click();
  await expect(page.getByText("capacity", { exact: true })).toBeVisible();
  await page.goto("/objects/" + findId("W01"));
  await page.getByText("Set capacity").click();
  await page.getByLabel("Value (cartons)").fill("450");
  await page.getByLabel("Source or correction reason").fill("Site plan");
  await page.getByText("Save property").click();
  await expect(page.getByText("450 cartons", { exact: true })).toBeVisible();
  await page.goto("/tools/explore");
  await expect(page.getByText("1 distinct shipment")).toBeVisible();
  const analyst = await browser.newPage();
  await login(analyst, "analyst");
  await sandbox(analyst);
  for (const actor of [page, analyst]) {
    await actor.goto("/tools/explore");
    await actor.getByText("Relationship patterns", { exact: true }).click();
    await actor.getByLabel("Starting code").fill("W01");
    await actor
      .getByLabel("Link 1", { exact: true })
      .selectOption("out/dispatched");
    await actor.getByText("Add link", { exact: true }).click();
    await actor
      .getByLabel("Link 2", { exact: true })
      .selectOption("out/billed");
    await actor.getByText("Run pattern").click();
    const count = actor === analyst ? 3 : 2;
    await expect(
      actor
        .locator(".pattern-step")
        .filter({ hasText: "billed → invoice" })
        .getByText(count + " distinct"),
    ).toBeVisible();
  }
  await expect(page.getByText(/I03/)).toHaveCount(0);
  await analyst.getByLabel("Pattern name").fill("Warehouse billing");
  await analyst.getByText("Save private pattern").click();
  await expect(analyst.getByText("Private pattern saved")).toBeVisible();
  await analyst.reload();
  await analyst.getByText("Relationship patterns", { exact: true }).click();
  await analyst.getByRole("button", { name: "Warehouse billing" }).click();
  await expect(
    analyst
      .locator(".pattern-step")
      .filter({ hasText: "billed → invoice" })
      .getByText("3 distinct"),
  ).toBeVisible();
  await analyst.goto("/tools/dossier");
  await analyst.getByLabel("Title", { exact: true }).fill("Logistics note");
  await analyst
    .getByLabel("Text", { exact: true })
    .fill("Inspect stock count.");
  await analyst.getByText("Create dossier").click();
  await analyst.getByText("Add document block").click();
  await analyst.getByLabel("Block style").selectOption("heading");
  await analyst.getByLabel("Block content").fill("Access plan");
  await analyst.getByText("Insert block").click();
  await analyst.getByText("Edit heading", { exact: true }).click();
  await analyst
    .getByLabel("Your text", { exact: true })
    .fill("Revised access plan");
  await expect(analyst.getByText("Block saved")).toBeVisible({
    timeout: 12000,
  });
  await expect(
    analyst.getByRole("heading", { name: "Revised access plan" }),
  ).toBeVisible();
  await analyst.getByText("Request review").click();
  await expect(analyst.getByText("in_review")).toBeVisible();
  const publisher = await browser.newPage();
  await login(publisher, "publisher");
  await sandbox(publisher);
  await publisher.goto("/tools/dossier");
  await publisher.getByText("Approve and publish").click();
  await expect(publisher.getByText("published", { exact: true })).toBeVisible();
  await analyst.goto("/tools/message");
  await analyst.getByLabel("Attach publication").selectOption({ index: 1 });
  await analyst
    .getByLabel("Text", { exact: true })
    .fill("Review the loading plan");
  await analyst.getByText("Send to channel").click();
  await analyst.getByText("Attachment · Logistics note").click();
  await expect(analyst.getByText("Inspect stock count.")).toBeVisible();
  await analyst.getByRole("link", { name: "Open attachment" }).click();
  await expect(
    analyst.getByRole("heading", { name: "Revised access plan" }),
  ).toBeVisible();
  // 18 and 20 · a restricted viewer explicitly opts into a pinned scene.
  await analyst.goto("/tools/deck");
  await analyst.getByLabel("Title", { exact: true }).fill("Dispatch briefing");
  await analyst.getByLabel("Text", { exact: true }).fill("Site access");
  await analyst.getByText("Create deck").click();
  await analyst.getByText("Add scene").click();
  await analyst.getByLabel("Scene layout").selectOption("split");
  await analyst.getByRole("textbox", { name: "Caption" }).fill("North ramp");
  await analyst.getByText("Pin scene").click();
  await analyst.getByText("Private speaker notes").click();
  await analyst
    .getByLabel("Notes for this scene")
    .fill("Private gate reminder");
  await analyst.getByText("Save speaker notes").click();
  await expect(analyst.locator(".personal-note p.prose")).toHaveText(
    "Private gate reminder",
  );
  await analyst.getByText("Preview as reader").click();
  const preview = analyst.getByRole("dialog", {
    name: "Workspace reader preview",
  });
  await expect(preview.locator(".scene-split h2")).toHaveText("North ramp");
  await expect(preview).not.toContainText("Private gate reminder");
  await preview.getByText("Close preview").click();
  await expect(
    analyst.getByRole("heading", { name: "North ramp" }),
  ).toBeVisible();
  await analyst.getByText("Request review").click();
  await expect(analyst.getByText("in_review")).toBeVisible();
  await publisher.goto("/tools/deck");
  await expect(publisher.getByText("Private gate reminder")).toHaveCount(0);
  await publisher.getByText("Approve and publish").click();
  await expect(publisher.getByText("published", { exact: true })).toBeVisible();
  const file = publisher.waitForEvent("download");
  await publisher.getByText("Download HTML").click();
  const exported = readFileSync(await (await file).path(), "utf8");
  expect(exported).toContain("North ramp");
  expect(exported).not.toContain("Private gate reminder");
  expect(exported).not.toContain("I03");
  const viewer = await browser.newPage();
  await login(viewer, "reader");
  await sandbox(viewer);
  await viewer.goto("/tools/deck");
  await expect(viewer.getByText("Download HTML")).toHaveCount(0);
  await viewer.getByText("Follow presenter", { exact: true }).click();
  await viewer.getByText("Pan east").click();
  await expect(viewer.locator(".scene svg")).toHaveAttribute(
    "viewBox",
    "10 0 300 150",
  );
  await viewer.getByText("Follow presenter", { exact: true }).click();
  await expect(viewer.locator(".scene svg")).toHaveAttribute(
    "viewBox",
    "0 0 300 150",
  );
  await expect(publisher.locator(".scene svg")).toHaveAttribute(
    "viewBox",
    "0 0 300 150",
  );
  await expect(viewer.getByText(/I03/)).toHaveCount(0);
  await viewer.reload();
  await expect(
    viewer.getByRole("heading", { name: "North ramp" }),
  ).toBeVisible();
  sandboxReader = await viewer.context().storageState();
  await viewer.close();
  await publisher.close();
  await analyst.goto("/tools/case");
  await analyst.getByLabel("Title").fill("Closure");
  await analyst.getByText("Create case").click();
  await analyst.getByText("New or revised option").click();
  await analyst.getByLabel("Option name").fill("East depot");
  await expect(analyst.getByLabel("Currency")).toHaveValue("USD");
  await expect(analyst.getByLabel("Horizon in days")).toHaveValue("7");
  await analyst.getByLabel("Total cost").fill("500");
  await analyst.getByLabel("Assumptions").fill("Delivery on time");
  await analyst.getByText("Add option").click();
  await expect(analyst.getByText(/East depot.*500/)).toBeVisible();
  await analyst.getByLabel("Assessment method").fill("Written quote");
  await analyst.getByText("Validate", { exact: true }).click();
  await expect(analyst.getByText("Validated · Written quote")).toBeVisible();
  await analyst.close();
});

test("T07 T08 remember a private network and pin an observation", async ({
  page,
}) => {
  await login(page, "analyst");
  await sandbox(page);
  await page.getByRole("link", { name: "Graph" }).first().click();
  await page.getByText("Expand shipment").click();
  await expect(page.locator(".canvas canvas").first()).toBeVisible();
  await page.getByLabel("Inspect node").selectOption({ label: "S01" });
  await page.getByText("Hide from view").click();
  await expect(page.getByText(/I03.*invoice/)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByText(/I03.*invoice/)).toBeVisible();
  await page.getByLabel("Layout name").fill("Inbound paths");
  await page.getByText("Save layout").click();
  await expect(page.getByText("Restore Inbound paths")).toBeVisible();
  await page.reload();
  await page.getByText("Restore Inbound paths").click();
  await expect(page.getByText(/I03.*invoice/)).toBeVisible();
  await page.getByRole("link", { name: "Map" }).first().click();
  await page.getByLabel("Inspection month").selectOption("Unknown");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByLabel("Inspection month").selectOption("");
  await page.getByText("Add note").first().click();
  await page.getByLabel("Map note W01").fill("Inspect ramp");
  await page.getByText("Pin note").first().click();
  await expect(page.getByText(/v\d+ · Inspect ramp/)).toBeVisible();
});

test("T17 T22 T23 local evidence survives a timeout and reconnect", async ({
  page,
}) => {
  await login(page, "analyst");
  await page.goto("/tools/lookup");
  await page.getByLabel("Simulate training source timeout").check();
  await page.getByText("Search sources").click();
  await expect(
    page.getByText("Training source timed out. Local results only."),
  ).toBeVisible();
  await expect(page.getByText(/Depot 01 has 10 cartons/)).toBeVisible();
  await page.getByText("Build manifest").click();
  await page.getByText("Check reconnect").click();
  await expect(page.getByText("20 checked · 0 conflicts")).toBeVisible();
});

test("T18 annotate and download only the selected segment", async ({
  page,
}) => {
  await login(page, "analyst");
  await sandbox(page);
  await page.goto("/tools/media");
  await page.getByLabel("Observation").fill("Check frame");
  await page.getByText("Save segment").click();
  await expect(
    page.getByRole("heading", { name: "Check frame" }),
  ).toBeVisible();
  const result = page.waitForEvent("download");
  await page.getByText("Download segment").click();
  expect((await result).suggestedFilename()).toEqual("segment.mp4");
});

test("T04 T20 resume a queued import after a stopped worker", async ({
  page,
}) => {
  const container = process.env.ATLAS_TEST_CONTAINER;
  test.skip(!container, "Requires the isolated bin/e2e server");
  await login(page, "analyst");
  await sandbox(page);
  await page.getByText("Import CSV").click();
  await page.getByText("Add W21").click();
  await page.getByText("Queue import").click();
  await expect(page.getByText(/· queued/)).toBeVisible();
  await page.getByText("Retry job").click();
  await expect(page.getByText(/· queued/)).toBeVisible();
  const { execFileSync } = await import("node:child_process");
  execFileSync("docker", [
    "exec",
    "-d",
    container!,
    "bundle",
    "exec",
    "ruby",
    "bin/jobs",
  ]);
  await expect(page.getByText("Review result")).toBeVisible({ timeout: 30000 });
  await page.getByText("Review result").click();
  await expect(page.getByText(/0 added · 1 unchanged/)).toBeVisible();
  await page.getByText("View inventory").click();
  await expect(page.getByText("2,312", { exact: true })).toBeVisible();
});

test("T19 administrator sees service health and revokes a reader with an open inventory", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Logistics", exact: true }).click();
  await page.getByLabel("Email address").fill("administrator@example.invalid");
  await page
    .getByLabel("Password")
    .fill(JSON.parse(readFileSync("tmp/demo-test.json", "utf8")).administrator);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Retention preview")).toBeVisible();
  await expect(page.getByText("Service health")).toBeVisible();
  await expect(page.getByText("Warehouse inventory")).toHaveCount(0);
  // This grant change is confined to the separate test Sandbox.
  if (!process.env.ATLAS_TEST_CONTAINER) return;
  const reader = await browser.newPage({ storageState: sandboxReader });
  if (!sandboxReader) {
    await login(reader, "reader");
    await sandbox(reader);
  }
  await reader.goto("/browse");
  await expect(
    reader.getByText("Depot 01", { exact: false }).first(),
  ).toBeVisible();
  await page
    .getByLabel("Workspace", { exact: true })
    .selectOption({ label: "Sandbox" });
  await expect(
    page.getByLabel("Workspace", { exact: true }).locator("option:checked"),
  ).toHaveText("Sandbox");
  const member = page
    .locator("form")
    .filter({ hasText: "reader@example.invalid" });
  const denied = member.getByLabel("Deny access");
  await expect(denied).not.toBeChecked();
  page.on("dialog", (dialog) => dialog.accept());
  const apply = async (deny: boolean) => {
    await denied.setChecked(deny);
    await member.getByText("Apply changes").click();
    await expect(
      member.getByText(deny ? /reader · Blocked/ : /reader · Active/),
    ).toBeVisible();
  };
  try {
    await apply(true);
    await expect(
      reader.getByRole("heading", { name: "Choose your interface" }),
    ).toBeVisible({
      timeout: 20000,
    });
    await expect(reader.getByText("Depot 01", { exact: false })).toHaveCount(0);
  } finally {
    await apply(false);
    await reader.close();
  }
});

test("Intelligence explains gaps, compares policies and links back to unchanged evidence", async ({
  page,
}) => {
  // Reuse the Showcase reader in a fresh context to stay within the real
  // sign-in budget. Running just this test still exercises the login form.
  if (showcaseReader) await page.context().addCookies(showcaseReader.cookies);
  else await login(page, "reader");
  await page.goto("/home");
  await page.getByRole("link", { name: "Analyze stock" }).click();
  await expect(page.getByText("7 sites below 80 cartons")).toBeVisible();
  await expect(
    page.getByText("250 cartons must cross regions to cover the gap."),
  ).toBeVisible();
  const toggle = page.getByRole("checkbox", {
    name: "Allow transfers between regions",
  });
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).toBeFocused();
  await expect(
    page.getByText("Allow cross-region transfers to cover 250 more cartons."),
  ).toBeVisible();
  await expect(page.getByText("2 moves", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /West.*250 needed/ }).click();
  await expect(
    page.getByText("250 more cartons needed from outside this scope."),
  ).toBeVisible();
  const ask = async (text: string) => {
    const field = page.getByLabel("Inventory question");
    await field.fill(text);
    await field.press("Enter");
  };
  await ask("How many cartons in East?");
  await expect(page.getByText("1,550 cartons across 10 sites")).toBeVisible();
  await ask("Top 3 sites by stock in West");
  await expect(page.getByText("Top 3 sites · 270 cartons")).toBeVisible();
  await page.getByRole("button", { name: /W10 r1/ }).click();
  await expect(page.getByText("100 cartons · West")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Top 3 sites · 270 cartons")).toBeVisible();
  await ask("Ship everything");
  await expect(page.getByRole("alert")).toContainText("couldn’t match");
  await expect(page.getByText("Stock evidence")).toHaveCount(0);
  await page.getByRole("button", { name: "Reset analysis" }).click();
  await expect(page.getByText("7 sites below 80 cartons")).toBeVisible();
  await page.getByLabel("Target (cartons)").fill("110");
  await expect(
    page.getByText("100 more cartons needed from outside this scope."),
  ).toBeVisible();
  await page.getByRole("button", { name: /Show \d+ moves/ }).click();
  await page.getByRole("button", { name: "Light mode" }).click();
  for (const width of [1440, 768, 360]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
});

test("Agency membership opens distinct workspaces and records a Police handover", async ({
  page,
}) => {
  if (agencyAnalyst) {
    await page.context().addCookies(agencyAnalyst.cookies);
    await page.goto("/home");
  } else await login(page, "analyst");
  const switchTo = async (label: string, name: string) => {
    await page.getByLabel("Workspace", { exact: true }).selectOption({ label });
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  };
  await switchTo("Police", "Incident desk");
  const title = "Fictional handover " + Date.now();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const save = async (note: string, revision: number) => {
    await dialog.getByLabel("Record note").fill(note);
    await button("Save record").click();
    await expect(
      dialog.getByText("Revision " + revision, { exact: false }),
    ).toBeVisible();
    await expect(dialog.getByText(note, { exact: true })).toBeVisible();
  };
  await button("New incident").click();
  await dialog.getByLabel("Title").fill(title);
  await save("Training intake", 1);
  await page.keyboard.press("Escape");
  await button("Alerts").click();
  await page.getByLabel("Find alert title").fill(title);
  await button("Find alerts").click();
  await expect(page.locator(".al-main h3")).toHaveText(title);
  await button("Claim alert").click();
  await expect(button("Mark reviewed")).toBeDisabled();
  await page.getByLabel("Review note").fill("Checked the original incident");
  await button("Mark reviewed").click();
  await expect(page.getByText(/No current alerts match/)).toBeVisible();
  await page.getByRole("button", { name: /^Reviewed\s*1$/ }).click();
  await expect(button("Reopen alert")).toBeDisabled();
  await button("Explore record").click();
  await button("Alert history").click();
  await page
    .getByRole("button", { name: /Checked the original incident/ })
    .click();
  await expect(dialog.locator(".cp-paper")).toContainText("Training intake");
  await page.keyboard.press("Escape");
  await button("Back to register").click();
  await page.getByText(title, { exact: true }).click();
  await page.keyboard.press("Escape");
  await button("Field review").click();
  await button("Analyze video").click();
  const dark = page
    .locator(".fr-results button")
    .filter({ hasText: "Dark frame" })
    .first();
  await expect(dark).toBeVisible({ timeout: 20000 });
  await dark.click();
  await button("Add observation").click();
  const option = dialog.locator("option").filter({ hasText: title });
  const record = await option.getAttribute("value");
  await dialog.getByLabel("Agency record").selectOption(record!);
  await dialog.getByLabel("Category").selectOption("Visibility");
  await dialog
    .getByLabel("Observation", { exact: true })
    .fill("Review the exposure change");
  await button("Save observation").click();
  await expect(
    page.getByText("Observation saved to record history."),
  ).toBeVisible();
  await button("Back to workspace").click();
  await page.getByText(title, { exact: true }).click();
  await expect(dialog.getByText("Review the exposure change")).toBeVisible();
  await expect(
    dialog.getByText(/Visibility · 15.*Training flight/),
  ).toBeVisible();
  await button("Replay observation").click();
  await expect(
    page.getByText(/Training flight · Visibility at 00:15/),
  ).toBeVisible();
  const local = page.getByLabel("Select local recording");
  await local.setInputFiles("public/training-flight-v1.mp4");
  await button("Forward one second").click();
  await button("Add observation").click();
  const localRecord = await option.getAttribute("value");
  await dialog.getByLabel("Agency record").selectOption(localRecord!);
  await dialog
    .getByLabel("Observation", { exact: true })
    .fill("Local file comparison");
  await button("Save observation").click();
  await expect(
    page.getByText("Observation saved to record history."),
  ).toBeVisible();
  await button("Back to workspace").click();
  await expect(dialog.getByText("Local file comparison")).toBeVisible();
  await dialog
    .getByRole("button", { name: "Replay observation" })
    .first()
    .click();
  await expect(button("Select original video")).toBeVisible();
  await local.setInputFiles("storage/demo/clip-0-1.mp4");
  await expect(page.getByText(/file does not match/)).toBeVisible();
  await local.setInputFiles("public/training-flight-v1.mp4");
  await expect(page.getByText(/File matches · Review at 00:01/)).toBeVisible();
  await button("Back to workspace").click();
  await button("Assign").click();
  await dialog.getByLabel("Receiving desk").selectOption("Community desk");
  await save("Desk assigned", 4);
  await button("Hand over").click();
  await dialog.getByLabel("Receiving desk").selectOption("Property office");
  await save("Handover confirmed", 5);
  await button("Add follow-up").click();
  await dialog
    .getByLabel("Follow-up title")
    .fill("Confirm the training handover");
  await save("Next step", 6);
  await expect(button("Resolve")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await button("Shift brief").click();
  await page.getByRole("button", { name: /My work/ }).click();
  await page.getByLabel("Filter shift priorities").fill(title);
  await page.locator(".shift-source").filter({ hasText: title }).click();
  await button("Accept follow-up").click();
  await save("Owner accepted", 7);
  await button("Complete follow-up").click();
  await save("Task finished", 8);
  await button("Resolve").click();
  await save("Returned", 9);
  await expect(dialog.getByText("Training intake")).toBeVisible();
  await page.keyboard.press("Escape");
  await button("Desk timing").click();
  await page.getByLabel("Report status").selectOption("Reassigned");
  await page.getByLabel("Find report waits").fill(title);
  const match = page.locator(".ins-item").filter({ hasText: title });
  await expect(match).toContainText("Resolved");
  await match.click();
  await expect(dialog.getByText("Handover confirmed")).toBeVisible();
  await page.keyboard.press("Escape");
  await button("AI Copilot").click();
  await button("Document intelligence").click();
  await button("Try sample").click();
  const proof = "Receipt" + Date.now();
  await page.getByLabel("Document title").fill("Receipt notes");
  await page
    .getByLabel("Document text", { exact: true })
    .fill("The training reference " + proof + " is due on 2026-01-14.");
  const ref = await page
    .getByLabel("Link to a record")
    .locator("option")
    .filter({ hasText: title })
    .getAttribute("value");
  await page.getByLabel("Link to a record").selectOption(ref!);
  await expect(button("Save reviewed document")).toBeDisabled();
  await page.getByLabel(/I reviewed the text/).check();
  await button("Save reviewed document").click();
  await expect(dialog.locator(".cp-paper")).toContainText(proof);
  await dialog.getByRole("button", { name: /Linked source/ }).click();
  await expect(dialog.getByText(title, { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await button("Ask Copilot").click();
  await page.getByLabel("Ask a question").fill("When is " + proof + " due?");
  await button("Ask").click();
  await expect(page.locator(".cp-result h2")).toContainText("2026-01-14");
  await page.locator(".cp-hit").first().click();
  await expect(dialog.locator(".cp-paper")).toContainText(proof);
  await button("Explore current connections").click();
  await expect(page.locator(".rv-root")).toContainText(title);
  await page.getByLabel("Relationship type").selectOption("Document");
  await expect(page.locator(".rv-node[aria-pressed=true]")).toContainText(
    "Receipt notes",
  );
  await button("Timeline").click();
  await page.getByLabel("Timeline filter").selectOption("tasks");
  await expect(page.locator(".rv-event")).toHaveCount(3);
  await button("Report").click();
  await expect(page.locator(".rv-paper")).toContainText("Receipt notes");
  await page.getByLabel("Reviewer note").fill("Reviewed " + proof);
  await page.getByLabel(/I reviewed this report/).check();
  await button("Save report").click();
  await expect(dialog.locator(".cp-paper")).toContainText("Reviewed " + proof);
  await dialog
    .locator("summary")
    .filter({ hasText: "Report citations" })
    .click();
  await dialog.getByRole("button", { name: /D1.*Receipt notes/ }).click();
  await expect(dialog.locator(".cp-paper")).toContainText(proof);
  await page.keyboard.press("Escape");
  await switchTo("CID", "Case files");
  await expect(page.getByText(title)).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Custody receipts" }),
  ).toBeVisible();
  await button("AI Copilot").click();
  await button("Universal search").click();
  await page.getByLabel("Search all sources").fill(proof);
  await button("Search").click();
  await expect(page.getByText(/No matches. Try fewer words/)).toBeVisible();
  await button("Custody ledger").click();
  await page.getByLabel("Find exhibits").fill("ARC-014");
  await expect(
    page.locator(".ins-event").filter({ hasText: "Register exhibit" }),
  ).toHaveCount(1);
  await button("Open file").click();
  await expect(dialog.getByText("Seal · ARC-014")).toBeVisible();
  await page.keyboard.press("Escape");
  await switchTo("Defence", "Equipment readiness");
  await expect(page.getByRole("slider")).toBeVisible();
  await button("Bay planner").click();
  await page.getByLabel("Repair bays").selectOption("1");
  await expect(page.locator(".ins-lane")).toHaveCount(1);
  await page.getByLabel("Hours per bay").press("Home");
  await expect(page.locator(".ins-line button")).toHaveCount(0);
  await button("Reset scenario").click();
  await expect(page.locator(".ins-lane")).toHaveCount(3);
  await switchTo("Logistics · Showcase", "Command center");
});

test("Agency shift exchange checks changed alerts before two-person acknowledgement", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const receivingContext = await browser.newContext();
  const receiver = await receivingContext.newPage();
  const press = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });
  const title = "Shift verification " + Date.now();
  const signIn = async (p: Page, role: string) => {
    await p.goto("/");
    await press(p, "Police").click();
    await p.getByLabel("Email address").fill(role + "@example.invalid");
    await p
      .getByLabel("Password")
      .fill(JSON.parse(readFileSync("tmp/demo-test.json", "utf8"))[role]);
    await press(p, "Sign in").click();
    await expect(
      p.getByRole("heading", { name: "Incident desk", exact: true }),
    ).toBeVisible();
  };
  const locate = async (p: Page) => {
    await press(p, "Alerts").click();
    await p.getByLabel("Find alert title").fill(title);
    await press(p, "Find alerts").click();
    await expect(p.locator(".al-main h3")).toHaveText(title);
  };
  try {
    await signIn(page, "analyst");
    await press(page, "New incident").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill(title);
    await dialog.getByLabel("Record note").fill("Shift exchange exercise");
    await press(page, "Save record").click();
    await expect(
      dialog.getByText("Shift exchange exercise", { exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await locate(page);
    await page.getByLabel("Review note").fill("Verify before shift change");
    await press(page, "Escalate").click();
    await expect(page.getByText("Publisher review required")).toBeVisible();
    await page.getByLabel("Assign reviewer").selectOption({ index: 1 });
    await page.getByLabel("Review note").fill("Please check the intake");
    await press(page, "Assign review").click();
    await expect(page.getByText(/Claimed by · Publisher/)).toBeVisible();
    await press(page, "Handovers").click();
    await press(page, "New handover").click();
    await page.getByLabel("Find handover alerts").fill(title);
    await press(page, "Search alerts").click();
    await page
      .locator(".ho-row button[aria-pressed]")
      .filter({ hasText: title })
      .click();
    await page.getByLabel("Brief title").fill(title);
    await page.getByLabel("Acknowledgement window").selectOption("1");
    await page.getByLabel("Receiving colleague").selectOption({ index: 1 });
    await page.getByLabel("Shift notes").fill("Check the review status");
    await page.getByLabel(/I checked the notes/).check();
    await press(page, "Send handover").click();
    await expect(press(page, "Withdraw handover")).toBeVisible();
    await page.getByLabel("Search handovers").fill(title);
    await press(page, "Find briefs").click();
    await page.getByRole("button", { name: /Due in 1h · 1$/ }).click();
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await press(page, "Readiness planner").click();
    await page.getByLabel("Plan B Shift hours").selectOption("3");
    await expect(page.locator(".rp-hours")).toBeVisible();
    await page.getByLabel("Preferred plan").selectOption("B");
    const note = "Reserve review time for " + title;
    await page.getByLabel("Decision note").fill(note);
    await expect(press(page, "Save decision")).toBeDisabled();
    await page.getByLabel(/I reviewed both projections/).check();
    await press(page, "Save decision").click();
    const saved = page.locator(".rp-history article").filter({ hasText: note });
    await expect(saved).toBeVisible();
    await page.getByLabel("Plan B Shift hours").selectOption("1");
    await expect(page.locator(".rp-hours")).toHaveCount(0);
    await saved
      .getByRole("button", { name: "Recalculate with current queue" })
      .click();
    await expect(page.getByLabel("Plan B Shift hours")).toHaveValue("3");
    await expect(saved).toContainText(note);
    const comparison = page.locator(".rp-baseline");
    await expect(comparison).toContainText(note);
    await expect(comparison).toContainText("Plan B · Original inputs");
    await page.getByLabel("Plan B Shift hours").selectOption("2");
    await expect(comparison).toContainText("Plan B · Inputs changed");
    await expect(comparison).toContainText("Plan A · Original inputs");
    await expect(saved).toContainText("3h");
    if (process.env.ATLAS_CAPTURE === "1")
      await page.screenshot({ path: "tmp/planner-replay.png", fullPage: true });
    await press(page, "Hide comparison").click();

    await page.getByLabel("Filter projected queue").selectOption("handover");
    await page
      .locator(".rp-task")
      .filter({ hasText: title })
      .getByRole("button", { name: "Open brief" })
      .click();
    await expect(press(page, "Withdraw handover")).toBeVisible();
    await signIn(receiver, "publisher");
    await locate(receiver);
    await receiver.getByLabel("Review note").fill("Desk confirmed");
    await press(receiver, "Clear escalation").click();
    await expect(press(receiver, "Mark reviewed")).toBeVisible();
    await press(receiver, "Handovers").click();
    await expect(
      receiver.getByText(/alerts changed since submission/),
    ).toBeVisible();
    await expect(press(receiver, "Acknowledge")).toHaveCount(0);
    for (const width of [360, 1440]) {
      await receiver.setViewportSize({ width, height: 960 });
      expect(
        await receiver.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    }
    const audit = await new AxeBuilder({ page: receiver })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
    if (process.env.ATLAS_CAPTURE === "1")
      await receiver.screenshot({
        path: "tmp/handover-changes.png",
        fullPage: true,
      });
    await receiver.getByLabel("Response note").fill("Include the confirmation");
    await press(receiver, "Return for correction").click();
    await expect(
      receiver.getByText("Returned · v2", { exact: true }),
    ).toBeVisible();
    await press(page, "Alerts").click();
    await press(page, "Handovers").click();
    await press(page, "Correct and resend").click();
    await page.getByLabel("Shift notes").fill("Confirmed with the desk");
    await page.getByLabel(/I checked the notes/).check();
    await press(page, "Send handover").click();
    await expect(page.getByText("Pending · v3", { exact: true })).toBeVisible();
    await press(receiver, "Alerts").click();
    await press(receiver, "Handovers").click();
    await expect(
      receiver.getByText("Confirmed with the desk", { exact: true }),
    ).toBeVisible();
    await receiver.getByLabel("Response note").fill("Received and checked");
    await expect(press(receiver, "Acknowledge")).toBeDisabled();
    await receiver.getByLabel(/I checked the handover/).check();
    await press(receiver, "Acknowledge").click();
    await expect(
      receiver.getByText("Acknowledged · v4", { exact: true }),
    ).toBeVisible();
    await receiver.getByRole("button", { name: /v1 · Pending/ }).click();
    await expect(
      receiver.getByText("Check the review status", { exact: true }),
    ).toBeVisible();
    await press(receiver, "Inspect r1").click();
    await expect(
      receiver.getByRole("dialog").locator(".cp-paper"),
    ).toContainText("Shift exchange exercise");
  } finally {
    await receivingContext.close();
  }
});

test("Briefing publication protects notes and lets readers follow or browse independently", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const editorContext = await browser.newContext();
  const reviewer = await editorContext.newPage();
  const audience = await browser.newContext();
  const viewer = await audience.newPage();
  const press = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });
  const title = "Workload exercise " + Date.now();
  const note = "Only editors see this detail";
  const feedback = "Add context to the first slide";
  async function enter(p: Page, role: string) {
    await p.goto("/");
    await press(p, "Police").click();
    await p.getByLabel("Email address").fill(role + "@example.invalid");
    await p
      .getByLabel("Password")
      .fill(JSON.parse(readFileSync("tmp/demo-test.json", "utf8"))[role]);
    await press(p, "Sign in").click();
    await press(p, "Alerts").click();
  }
  try {
    await enter(page, "analyst");
    await press(page, "Readiness planner").click();
    await page
      .getByLabel("Decision note")
      .fill("Exercise, preserve the earlier shift");
    await page.getByLabel(/I reviewed both projections/).check();
    await press(page, "Save decision").click();
    await expect(page.getByText(/saved to workspace history/)).toBeVisible();
    const latest = page.locator(".rp-history article").first();
    await expect(latest).toContainText("Exercise, preserve the earlier shift");
    await latest.getByRole("button", { name: "Create briefing" }).click();
    await expect(page.getByLabel("Saved decision")).not.toHaveValue("");
    await expect(page.getByLabel("Audience text")).toHaveValue("");
    await press(page, "2 · Workload by plan").click();
    await expect(page.locator(".bs-result")).toHaveCount(2);
    await expect(
      press(page, "3 · If each item takes 25% longer"),
    ).toBeVisible();
    if (process.env.ATLAS_CAPTURE === "1")
      await page.screenshot({
        path: "tmp/briefing-template.png",
        fullPage: true,
      });
    await press(page, "Cancel edit").click();
    await press(page, "New briefing").click();
    await page.getByLabel("Briefing title").fill(title);
    await page
      .getByLabel("Audience text")
      .fill("Training estimates for the next desk");
    await page.getByLabel(/Speaker notes/).fill(note);
    await page.getByLabel("Saved decision").selectOption({ index: 1 });
    await press(page, "Plan comparison").click();
    await press(page, "Delay test").click();
    await press(page, "Move earlier").click();
    await press(page, "Save draft").click();
    await expect(press(page, "Edit briefing")).toBeVisible();
    await expect(press(page, "Publish briefing")).toHaveCount(0);
    await page.getByLabel("Slide feedback").fill(feedback);
    await press(page, "Add comment").click();
    await expect(page.getByText(feedback, { exact: true })).toBeVisible();
    await enter(viewer, "reader");
    await press(viewer, "Briefing studio").click();
    await expect(viewer.locator(".bs-library")).toContainText(
      /Published|No published/,
    );
    await expect(viewer.getByText(title)).toHaveCount(0);
    await enter(reviewer, "publisher");
    await press(reviewer, "Briefing studio").click();
    await expect(reviewer.getByText(feedback, { exact: true })).toBeVisible();
    await expect(press(reviewer, "Publish briefing")).toBeDisabled();
    await reviewer.getByLabel(/I reviewed all 3 slides/).check();
    await press(reviewer, "Publish briefing").click();
    await press(reviewer, "Present").click();
    const modal = reviewer.getByRole("dialog");
    await modal.getByRole("button", { name: "Next slide" }).click();
    await modal.getByRole("button", { name: "Share this slide" }).click();
    await expect(modal.getByText(/Shared slide 2/)).toBeVisible();
    await press(viewer, "Alerts").click();
    await press(viewer, "Briefing studio").click();
    await expect(viewer.getByRole("heading", { name: title })).toBeVisible({
      timeout: 20000,
    });
    await expect(viewer.getByText(note)).toHaveCount(0);
    await expect(viewer.getByText(feedback)).toHaveCount(0);
    await expect(press(viewer, "Edit briefing")).toHaveCount(0);
    await press(viewer, "Present").click();
    const screen = viewer.getByRole("dialog");
    await screen.getByRole("button", { name: "Follow presenter" }).click();
    await expect(
      screen.getByText("If each item takes 25% longer"),
    ).toBeVisible();
    await screen.getByRole("button", { name: "Next slide" }).click();
    await expect(screen.getByText("Workload by plan")).toBeVisible();
    await expect(modal.getByText(/Shared slide 2/)).toBeVisible();
    await expect(
      screen.getByRole("button", { name: "Follow presenter" }),
    ).toBeVisible();
    for (const width of [360, 1440]) {
      await viewer.setViewportSize({ width, height: 960 });
      await expect
        .poll(() => screen.evaluate((e) => e.scrollWidth <= e.clientWidth))
        .toBe(true);
      const audit = await new AxeBuilder({ page: viewer })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual(
        [],
      );
      if (process.env.ATLAS_CAPTURE === "1")
        await viewer.screenshot({
          path: "tmp/briefing-audience" + width + ".png",
        });
    }
    await modal.getByRole("button", { name: "End sharing" }).click();
    await expect(
      modal.getByText("No shared slide", { exact: false }),
    ).toBeVisible();
    await reviewer.keyboard.press("Escape");
    await viewer.keyboard.press("Escape");
    await expect(press(viewer, "Action tracker")).toHaveCount(0);
    await expect(press(viewer, "Create action")).toHaveCount(0);
    await reviewer.getByLabel("Compare revisions").selectOption({ index: 1 });
    await expect(reviewer.getByText(/changed fields/)).toBeVisible();
    await reviewer.getByLabel("Search briefings").fill(title);
    await press(reviewer, "Search").click();
    await reviewer.getByLabel("Library view").selectOption("published");
    await expect(reviewer.getByRole("heading", { name: title })).toBeVisible();
    await press(reviewer, "Next slide").click();
    await press(reviewer, "Create action").click();
    const action = "Review delay estimates " + Date.now();
    await reviewer.getByLabel("Action title").fill(action);
    await reviewer
      .getByLabel("Instructions", { exact: true })
      .fill("Check the estimate against the published comparison.");
    await reviewer.getByLabel("Due within").selectOption("8");
    await press(reviewer, "Assign action").click();
    await expect(reviewer.getByRole("heading", { name: action })).toBeVisible();
    await press(page, "Action tracker").click();
    const locateAction = async (p: Page) => {
      await p.getByLabel("Search actions").fill(action);
      await press(p, "Find actions").click();
      await expect(p.getByRole("heading", { name: action })).toBeVisible();
    };
    await locateAction(page);
    await press(page, "Accept").click();
    await page
      .getByLabel("Confirm responsibility")
      .fill("Checking with the desk");
    await press(page, "Confirm accept").click();
    await press(page, "Block").click();
    await page
      .getByLabel("What is blocking progress?")
      .fill("Waiting for the second estimate");
    await press(page, "Confirm block").click();
    await expect(page.getByText(/Work is blocked/)).toBeVisible();
    await expect(press(page, "Submit")).toHaveCount(0);
    await press(page, "Resume").click();
    await page
      .getByLabel("How was the blocker resolved?")
      .fill("Estimate received");
    await press(page, "Confirm resume").click();
    const submit = async (note: string) => {
      await press(page, "Submit").click();
      await page.getByLabel(/Describe the work completed/).fill(note);
      await press(page, "Confirm submit").click();
      await expect(
        page.getByText("Waiting for independent verification."),
      ).toBeVisible();
      await expect(press(page, "Verify")).toHaveCount(0);
    };
    await submit("First estimate checked");
    await locateAction(reviewer);
    await press(reviewer, "Return").click();
    await reviewer
      .getByLabel("Explain what needs correction")
      .fill("Include the slower case");
    await press(reviewer, "Confirm return").click();
    await expect(reviewer.locator(".ba-update")).toContainText(
      "Include the slower case",
    );
    await locateAction(page);
    await expect(page.locator(".ba-update")).toContainText(
      "Include the slower case",
    );
    await submit("Both estimates checked against slide two");
    await locateAction(reviewer);
    await press(reviewer, "View original slide").click();
    await expect(reviewer.locator(".ba .bs-canvas")).toContainText(
      "If each item takes 25% longer",
    );
    await press(reviewer, "Verify").click();
    await reviewer
      .getByLabel("Record what you verified")
      .fill("Both projections agree with the briefing.");
    await expect(press(reviewer, "Confirm verify")).toBeDisabled();
    await reviewer.getByLabel(/I checked the submitted work/).check();
    for (const width of [360, 1440]) {
      await reviewer.setViewportSize({ width, height: 960 });
      expect(
        await reviewer.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const audit = await new AxeBuilder({ page: reviewer })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual(
        [],
      );
      if (process.env.ATLAS_CAPTURE === "1")
        await reviewer.screenshot({
          path: "tmp/action-review" + width + ".png",
          fullPage: true,
        });
    }
    await press(reviewer, "Confirm verify").click();
    await expect(reviewer.locator(".ba-history article")).toHaveCount(8);
    await expect(reviewer.locator(".ba-history article").first()).toContainText(
      "Verified",
    );
    await press(reviewer, "After-action review").click();
    await reviewer.getByRole("button", { name: /^Verified [0-9]/ }).click();
    const record = reviewer.locator(".aar-item").filter({ hasText: action });
    await expect(record).toContainText("Revision 8");
    await expect(press(reviewer, "Save report")).toBeDisabled();
    const reviewNote = "Follow up on " + action;
    await reviewer.getByLabel("Review note").fill(reviewNote);
    await reviewer.getByLabel(/I checked the figures/).check();
    await press(reviewer, "Save report").click();
    await expect(reviewer.getByText(reviewNote, { exact: true })).toBeVisible();
    await expect(press(reviewer, "Save report")).toHaveCount(0);
    await expect(record).toContainText("Revision 8");
    for (const width of [1440, 360]) {
      await reviewer.setViewportSize({ width, height: 960 });
      expect(
        await reviewer.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const audit = await new AxeBuilder({ page: reviewer })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual(
        [],
      );
      if (process.env.ATLAS_CAPTURE === "1")
        await reviewer.screenshot({
          path: "tmp/after-action" + width + ".png",
          fullPage: true,
        });
    }
    await reviewer.getByRole("button", { name: /^Blocked/ }).click();
    await expect(record).toContainText("Revision 3");
    await record.getByRole("button", { name: "Open current action" }).click();
    await expect(reviewer.locator(".ba-history article").first()).toContainText(
      "Verified",
    );
  } finally {
    await editorContext.close();
    await audience.close();
  }
});
