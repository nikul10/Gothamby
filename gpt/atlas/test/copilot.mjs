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
  const fixture = await context.newPage();
  await fixture.setContent(
    '<body style="background:white;font:36px Arial;padding:24px">TRAINING FILE 4567<br/>Inspection completed</body>',
  );
  const pdf = await fixture.pdf();
  const jpeg = await fixture.screenshot({
    type: "jpeg",
    clip: { x: 0, y: 0, width: 710, height: 170 },
  });
  const scan = await fixture.screenshot({
    clip: { x: 0, y: 0, width: 710, height: 170 },
  });
  await fixture.setContent(
    '<img width="700" src="data:image/png;base64,' +
      scan.toString("base64") +
      '"/>',
  );
  const scannedPdf = await fixture.pdf();
  await fixture.close();
  const origin = "http://127.0.0.1:" + port;
  let reading = false;
  context.on("request", (r) => {
    if (r.url().startsWith("http") && new URL(r.url()).origin !== origin)
      errors.push("Off-origin request");
    if (reading && r.method() !== "GET")
      errors.push("Unexpected write during preview");
  });
  await page.goto("/");
  await button("Police").click();
  await page.getByLabel("Email address").fill("analyst@example.invalid");
  await page
    .getByLabel("Password")
    .fill(
      JSON.parse(readFileSync("tmp/demo-development.json", "utf8")).analyst,
    );
  await button("Sign in").click();
  await button("AI Copilot").click();
  await button("Document intelligence").click();
  const text = page.getByLabel("Document text", { exact: true });
  reading = true;
  for (const [name, buffer, mimeType] of [
    ["text.pdf", pdf, "application/pdf"],
    ["notes.txt", Buffer.from("TRAINING FILE 4567"), "text/plain"],
    ["scan.png", scan, "image/png"],
    ["scan.jpg", jpeg, "image/jpeg"],
    ["scan.pdf", scannedPdf, "application/pdf"],
  ]) {
    await button("Clear").click();
    await page
      .getByLabel("Choose document")
      .setInputFiles({ name, buffer, mimeType });
    await page.waitForFunction(
      () =>
        document.querySelector(".cp-pages textarea")?.value.includes("4567") ||
        document.querySelector(".cp [role=alert]"),
      null,
      { timeout: 35000 },
    );
    assert(
      (await text.inputValue()).includes("4567"),
      "Extraction failed for " + name,
    );
    console.error("Read local fixture", name);
  }
  reading = false;
  await button("Try sample").click();
  await inspect("document-review");
  await button("Ask Copilot").click();
  for (const [portal, question, keyword] of [
    ["Police", "Show open urgent incidents", "Community"],
    ["CID", "Pending custody transfers", "ARC-014"],
    ["Defence", "Total repair hours", "generator"],
  ]) {
    if (portal !== "Police") {
      await page
        .getByLabel("Workspace", { exact: true })
        .selectOption({ label: portal });
      await button("AI Copilot").click();
    }
    await page.getByRole("heading", { name: "Suggested questions" }).waitFor();
    if (portal === "Police") await inspect("copilot");
    await page
      .locator(".cp-prompts button")
      .filter({ hasText: question })
      .click();
    await page.getByText("Verified register query", { exact: false }).waitFor();
    await page.locator(".cp-hit").first().click();
    await page.locator(".cp-source").waitFor();
    if (portal === "CID") await inspect("citation");
    await page.keyboard.press("Escape");
    await inspect("answer-" + portal);
    await button("Universal search").click();
    await page.getByLabel("Search all sources").fill(keyword);
    await button("Search").click();
    await page.locator(".cp-hit").first().waitFor();
    if (portal === "CID") {
      await page.getByLabel("Match", { exact: true }).selectOption("any");
      await page
        .getByLabel("Search all sources")
        .fill('"ARC-014" unmatched999');
      await button("Search").click();
      await page.locator(".cp-hit mark").first().waitFor();
      await inspect("universal-search");
      await button("Reset filters").click();
      await button("Search").click();
      await page.getByText(/No matches. Try fewer words/).waitFor();
      await button("Due in 24 hours").click();
      await page
        .getByText(/Active follow-ups due in the next 24 hours/)
        .waitFor();
    }
  }
  await button("Sign out").click();
  console.log(
    JSON.stringify(
      {
        engine: browser.version(),
        results,
        fixtures: ["text PDF", "plain text", "PNG OCR", "JPEG OCR", "PDF OCR"],
        errors,
      },
      null,
      2,
    ),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
