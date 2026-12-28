import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { checkExchange } from "../test/contracts.mjs";

test("hypotheses compare pinned sources, preserve judgments and enforce reader access", async ({
  browser,
}) => {
  test.setTimeout(90000);
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  const question = "Which custody entry needs confirmation? " + Date.now();
  const press = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });
  async function enter(p: Page, role: string) {
    await p.goto("/");
    await press(p, "CID").click();
    await p.getByLabel("Email address").fill(role + "@example.invalid");
    await p
      .getByLabel("Password")
      .fill(JSON.parse(readFileSync("tmp/demo-test.json", "utf8"))[role]);
    await press(p, "Sign in").click();
    await press(p, "Record review").click();
    const select = p.getByLabel("Focus record");
    const id = await select
      .locator("option")
      .filter({ hasText: "Archive reconciliation" })
      .first()
      .getAttribute("value");
    await select.selectOption(id!);
    await press(p, "Hypotheses").click();
  }
  try {
    await enter(page, "analyst");
    await page.getByLabel("Analytical question").fill(question);
    await press(page, "Timeline").click();
    await press(page, "Hypotheses").click();
    await expect(page.getByLabel("Analytical question")).toHaveValue(question);
    await press(page, "Add hypothesis").click();
    await page
      .getByLabel("Hypothesis 3", { exact: true })
      .fill("Duplicate entry");
    await press(page, "Remove hypothesis 3").click();
    await press(page, "Choose sources").click();
    await page
      .locator(".hx-source")
      .filter({ hasText: "Register exhibit" })
      .first()
      .getByRole("button", { name: "Add source" })
      .click();
    await press(page, "Close sources").click();
    for (const i of [1, 2]) {
      await page.getByLabel("E" + i + " against H1").selectOption("Supports");
      await page
        .getByLabel("E" + i + " against H2")
        .selectOption(i === 1 ? "Conflicts" : "Neutral");
      await page
        .getByLabel("Reason for E" + i)
        .fill(
          i === 1
            ? "A transfer offer is recorded."
            : "The seal appears in the exercise register.",
        );
    }
    await expect(page.locator(".hx-readout strong")).toHaveText("H1");
    await page.getByRole("button", { name: /Without E1 \+ E2/ }).click();
    await expect(page.locator(".hx-readout strong")).toHaveText(
      "Awaiting evidence",
    );
    await page.getByRole("button", { name: /All sources/ }).click();
    await page
      .getByLabel("Assessment", { exact: true })
      .fill("The transfer remains unconfirmed.");
    await page
      .getByRole("combobox", { name: "Confidence", exact: true })
      .selectOption("Low");
    const checked = page.getByLabel(/I checked all citations/);
    await checked.check();
    await expect(press(page, "Save assessment")).toBeDisabled();
    await page
      .getByLabel("Information gap")
      .fill("Look for the receipt in the companion register.");
    await expect(checked).not.toBeChecked();
    await checked.check();
    const saved = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" && r.url().endsWith("/assessments"),
    );
    await press(page, "Save assessment").click();
    const response = await saved;
    expect(response.status()).toBe(201);
    checkExchange(
      "post",
      "/agency/review/{stream}/assessments",
      response.request().postDataJSON(),
      201,
      await response.json(),
    );
    await expect(page.getByText(/Assessment saved/)).toBeVisible();
    await page
      .locator("#hx-history")
      .getByText(question, { exact: true })
      .click();
    await expect(press(page, "Save assessment")).toHaveCount(0);
    await expect(page.locator(".hx-readout strong")).toHaveText("H1");
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: 960 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(audit.violations.map((v) => [v.id, v.nodes[0].target])).toEqual(
        [],
      );
      if (process.env.ATLAS_CAPTURE === "1")
        await page.screenshot({
          path: "tmp/matrix" + width + ".png",
          fullPage: true,
        });
    }
    await page.locator(".hx-evidence button").first().click();
    await expect(page.locator(".cp-source")).toBeVisible();
    await page.keyboard.press("Escape");
    await press(page, "Sign out").click();
    await expect(press(page, "CID")).toBeVisible();
    const history = page.waitForResponse(
      (r) =>
        r.request().method() === "GET" && r.url().includes("/assessments?"),
    );
    await enter(page, "reader");
    const list = await history;
    checkExchange(
      "get",
      "/agency/review/{stream}/assessments",
      undefined,
      list.status(),
      await list.json(),
    );
    await page
      .locator("#hx-history")
      .getByText(question, { exact: true })
      .click();
    await expect(
      page.getByText("The transfer remains unconfirmed.", { exact: true }),
    ).toBeVisible();
    await expect(press(page, "Save assessment")).toHaveCount(0);
    await page.locator(".hx-evidence button").last().click();
    await expect(page.locator(".cp-source")).toBeVisible();
  } finally {
    await context.close();
  }
});
