import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("sign-in survives the session timer and refocus before authenticating", async ({
  page,
  context,
}) => {
  let checks = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/v1/me") checks++;
  });
  await page.clock.install();
  await page.goto("/");
  await page.getByRole("button", { name: "Police", exact: true }).click();
  const email = page.getByLabel("Email address");
  const password = page.getByLabel("Password", { exact: true });
  await email.fill("analyst@example.invalid");
  await password.fill("deliberately-incorrect");

  // Simulate leaving the form to look up a password and coming back.
  const other = await context.newPage();
  await other.bringToFront();
  await page.clock.fastForward(11000);
  await page.bringToFront();
  await other.close();
  await expect(email).toHaveValue("analyst@example.invalid");
  await expect(password).toHaveValue("deliberately-incorrect");
  expect(checks).toBe(1);
  await password.press("Enter");
  await expect(page.getByRole("alert")).toContainText(
    "Check email and password",
  );
  await page.clock.fastForward(11000);
  await expect(email).toHaveValue("analyst@example.invalid");
  await password.fill(
    JSON.parse(readFileSync("tmp/demo-test.json", "utf8")).analyst,
  );
  await password.press("Enter");
  const desk = page.getByRole("heading", {
    name: "Incident desk",
    exact: true,
  });
  await expect(desk).toBeVisible();
  const before = checks;
  await page.clock.fastForward(11000);
  await expect.poll(() => checks).toBeGreaterThan(before);
  await page.reload();
  await expect(desk).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("button", { name: "Police", exact: true }),
  ).toBeVisible();
});
