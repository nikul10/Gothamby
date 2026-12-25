// Isolated development browser. Chromium provides synthetic camera frames and
// the serial double only exposes the read side of two MAVLink reference packets.
import { chromium, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import assert from "node:assert/strict";
const report = { views: [], errors: [], signals: [] };
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
  args: ["--use-fake-device-for-media-stream"],
});
try {
  const context = await browser.newContext({
    permissions: ["camera"],
    viewport: { width: 1440, height: 960 },
  });
  const page = await context.newPage();
  const button = (name) => page.getByRole("button", { name, exact: true });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => report.errors.push(e.name));
  const served = [];
  page.on("request", (r) => {
    if (r.url().startsWith("http")) served.push(r.url());
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "serial", {
      value: {
        async requestPort() {
          return {
            async open() {},
            async close() {
              window.closedPort = true;
            },
            readable: new ReadableStream({
              start(c) {
                c.enqueue(
                  Uint8Array.from(
                    "fd090000002a010000000000000002030003039a9ffd1f0000012a010100000700000007000000070000009a013c3cd2003200000000000000000000004a713c".match(
                      /../g,
                    ),
                    (x) => parseInt(x, 16),
                  ),
                );
              },
            }),
          };
        },
      },
    });
  });
  await page.goto("http://127.0.0.1:3000/");
  await button("Defence").click();
  await page.getByLabel("Email address").fill("analyst@example.invalid");
  await page
    .getByLabel("Password")
    .fill(
      JSON.parse(readFileSync("tmp/demo-development.json", "utf8")).analyst,
    );
  await button("Sign in").click();
  await button("Field review").waitFor();
  assert(
    !served.some(
      (u) => u.includes("FieldReview-") || u.includes("training-flight"),
    ),
  );
  const writes = [];
  page.on("request", (request) => {
    if (request.method() === "POST")
      writes.push(new URL(request.url()).pathname);
  });
  await button("Field review").click();
  await button("Play replay").click();
  await page.waitForFunction(
    () => document.querySelector("video")?.currentTime > 0.22,
  );
  await button("Pause replay").click();
  await button("Forward one second").click();
  await button("Rotate right").click();
  await button("Zoom in").click();
  await button("Measure ground distance").click();
  const target = page.getByRole("img", { name: /Survey map/ });
  await target.click({ position: { x: 127, y: 140 } });
  await target.click({ position: { x: 232, y: 177 } });
  await page.getByText(/m · ground/).waitFor();
  await button("Reset map").click();
  await page.locator("video").evaluate((v) => (v.currentTime = 6));
  const start = Date.now();
  await button("Analyze video").click();
  await page.getByRole("heading", { name: "Frame analysis" }).waitFor();
  report.scanMs = Date.now() - start;
  report.signals = await page.locator(".fr-results button").allTextContents();
  for (const target of [
    "Scene change00:11",
    "Dark frame00:15",
    "Scene change00:21",
  ])
    assert(
      report.signals.some((label) => label.startsWith(target)),
      target,
    );
  await expect(page.locator("video")).toHaveJSProperty("currentTime", 6);
  for (const width of [1440, 1024, 768, 360]) {
    await page.setViewportSize({ width, height: 950 });
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    const actual = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    const violations = audit.violations.map((v) => [v.id, v.nodes[0].target]);
    report.views.push({ width, actual, violations });
    if (actual > width || violations.length) report.errors.push(width);
    if (process.env.ATLAS_CAPTURE === "1")
      await page.screenshot({
        path: "tmp/field" + width + ".png",
        fullPage: true,
      });
  }
  await page.setViewportSize({ width: 1260, height: 900 });
  await page
    .locator(".fr-results button")
    .filter({ hasText: "Dark frame" })
    .first()
    .click();
  await button("Add observation").click();
  await page.getByRole("dialog").getByText("Training flight 01").waitFor();
  await page.keyboard.press("Escape");
  await button("Drone link").click();
  await button("Connect USB").click();
  await page.getByText("74%", { exact: true }).waitFor();
  await page.getByText("Stale · check connection").waitFor();
  await expect(page.getByText("74%", { exact: true })).toHaveCount(0);
  await button("Disconnect").click();
  await page.waitForFunction(() => window.closedPort);
  await button("Drone link").click();
  await button("Load survey").click();
  await page
    .getByLabel("Flight CSV")
    .setInputFiles("public/example-flight.csv");
  await page
    .getByLabel("GeoJSON map")
    .setInputFiles("public/example-site.geojson");
  await button("Apply layers").click();
  await page.getByText("Local survey").waitFor();
  await button("Play replay").click();
  await button("Pause replay").click();
  await page
    .getByLabel("Select local recording")
    .setInputFiles("public/training-flight-v1.mp4");
  await expect(button("Add observation")).toBeEnabled();
  await button("Add observation").click();
  await page
    .getByRole("dialog")
    .getByText(/SHA-256/)
    .waitFor();
  await page.keyboard.press("Escape");
  await button("Start camera").click();
  await button("Stop camera").waitFor();
  await page.evaluate(() => {
    window.capture = document.querySelector("video").srcObject.getTracks()[0];
  });
  await button("Back to workspace").click();
  await page.waitForFunction(() => window.capture.readyState === "ended");
  assert.deepEqual(writes, []);
  report.deviceTests = "Simulated serial packets and Chromium test camera";
  report.reviewPostCount = writes.length;
  assert(served.every((u) => new URL(u).origin === "http://127.0.0.1:3000"));
} finally {
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
}
assert.deepEqual(report.errors, []);
