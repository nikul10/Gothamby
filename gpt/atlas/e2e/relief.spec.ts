import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { checkExchange } from "../test/contracts.mjs";

test("Defence shelter exercise compares outages, preserves a reviewed run and restricts changes", async ({
  browser,
}) => {
  test.setTimeout(150000);
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const enter = async (role: string) => {
    await page.goto("/");
    await button("Defence").click();
    await page.getByLabel("Email address").fill(role + "@example.invalid");
    await page
      .getByLabel("Password")
      .fill(JSON.parse(readFileSync("tmp/demo-test.json", "utf8"))[role]);
    await button("Sign in").click();
    const preview = page.waitForResponse((r) =>
      r.url().endsWith("/relief/preview"),
    );
    await button("Relief exercise").click();
    const response = await preview;
    checkExchange(
      "post",
      "/agency/relief/preview",
      response.request().postDataJSON(),
      response.status(),
      await response.json(),
    );
    await expect(page.locator(".rc-readout")).toBeVisible();
  };
  try {
    await enter("analyst");
    await page.getByLabel("Display time zone").selectOption("Asia/Kolkata");
    await expect(page.locator(".rc-readout")).toContainText("GMT+5:30");
    const slider = page.getByRole("slider", { name: "Inspect exercise hour" });
    await slider.press("Home");
    await expect(page.locator(".rc-readout")).toContainText("Hour 1 ·");
    await slider.press("End");
    await expect(page.locator(".rc-readout")).toContainText("Hour 48 ·");
    await page.getByLabel("Starting stock (L)").fill("6500");
    await button("Run comparison").click();
    await expect(
      page.getByText("Starting stock exceeds tank capacity."),
    ).toBeVisible();
    await page.getByLabel("Starting stock (L)").fill("2400");
    await page.getByLabel("Extra stock (L)").fill("3700");
    await button("Run comparison").click();
    await expect(
      page.getByText("Starting stock plus extra stock exceeds tank capacity."),
    ).toBeVisible();
    await page.getByLabel("Extra stock (L)").fill("300");
    await page.getByLabel("Power outage (h)").fill("16");
    await page.getByLabel("Delivery delay (h)").fill("14");
    await button("Run comparison").click();
    await expect(page.getByText(/Production offline for 16 h/)).toBeVisible();
    await expect(page.locator(".ins-facts")).toContainText("+8 h");
    await page
      .getByRole("button", { name: /^\+8 to \+/ })
      .first()
      .click();
    await expect(slider).toBeFocused();
    await expect(slider).toHaveValue("8");
    await expect(button("Save exercise")).toBeDisabled();
    const note = "Check shelter refill timing.";
    const reviewed =
      "Compare the remaining gap with six hours of backup power.";
    await page.getByLabel("Exercise note").fill(note);
    const box = page.getByLabel(/I reviewed both scenarios/);
    await box.check();
    await button("Run comparison").click();
    await expect(page.getByLabel("Exercise note")).toHaveValue(note);
    await expect(box).not.toBeChecked();
    await box.check();
    await page.getByLabel("Exercise note").fill(reviewed);
    await expect(box).not.toBeChecked();
    await box.check();
    const lab = button("Stress lab · 25 cases");
    const cells = page.locator(".sl-grid button");
    const center = page.getByRole("heading", {
      name: "16 h outage · 14 h delay",
    });
    await lab.click();
    await expect(cells).toHaveCount(25);
    await expect(center).toBeVisible();
    await button("Original").click();
    await expect(cells.nth(12)).toHaveAttribute("aria-pressed", "true");
    await cells.first().click();
    await expect(
      page.getByRole("heading", { name: "4 h outage · 2 h delay" }),
    ).toBeVisible();
    await button("Largest remaining shortfall").click();
    await expect(button("With safeguards")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await button("Exercise timing").click();
    await expect(center).toBeVisible();
    const totals = await page.locator(".ins-facts").innerText();
    for (const view of ["relief", "stress"]) {
      await (view === "relief" ? button("Hourly forecast") : lab).click();
      for (const width of [1440, 1024, 768, 360]) {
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
            path: "tmp/" + view + width + ".png",
            fullPage: true,
          });
      }
    }
    const posted = page.waitForResponse(
      (r) =>
        r.request().method() === "POST" && r.url().endsWith("/agency/relief"),
    );
    await button("Save exercise").click();
    const response = await posted;
    expect(response.status()).toBe(201);
    const saved = await response.json();
    checkExchange(
      "post",
      "/agency/relief",
      response.request().postDataJSON(),
      201,
      saved,
    );
    await expect(page.locator(".rc-note")).toHaveText(reviewed);
    await expect(page.getByLabel("Power outage (h)")).toBeDisabled();
    await button("Recalculate with current equipment").click();
    await expect(page.getByLabel("Power outage (h)")).toHaveValue("16");
    await expect(page.getByLabel("Power outage (h)")).toBeEnabled();
    await button("Sign out").click();
    await expect(button("Defence")).toBeVisible();
    const list = page.waitForResponse(
      (r) =>
        r.request().method() === "GET" && r.url().endsWith("/agency/relief"),
    );
    await enter("reader");
    const history = await list;
    checkExchange(
      "get",
      "/agency/relief",
      undefined,
      200,
      await history.json(),
    );
    const detail = page.waitForResponse((r) =>
      r.url().endsWith("/agency/relief/" + saved.id),
    );
    await page.getByLabel("Exercise history").selectOption(saved.id);
    const result = await detail;
    checkExchange(
      "get",
      "/agency/relief/{id}",
      undefined,
      result.status(),
      await result.json(),
    );
    await expect(page.locator(".rc-note")).toHaveText(reviewed);
    await expect(button("Save exercise")).toHaveCount(0);
    await lab.click();
    await expect(center).toBeVisible();
    await expect(page.getByLabel("Extra stock (L)")).toBeDisabled();
    await expect(page.getByLabel("Extra stock (L)")).toHaveValue("300");
    expect(await page.locator(".ins-facts").innerText()).toEqual(totals);
    await button("Hourly forecast").click();
    await page
      .getByRole("button", { name: /Water filter/ })
      .first()
      .click();
    await expect(page.locator(".cp-source")).toBeVisible();
    await page.keyboard.press("Escape");
    await page
      .getByLabel("Workspace", { exact: true })
      .selectOption({ label: "Police" });
    await expect(
      page.getByRole("heading", { name: "Incident desk", exact: true }),
    ).toBeVisible();
    await expect(button("Relief exercise")).toHaveCount(0);
  } finally {
    await context.close();
  }
});
