import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const browserName = process.env.ATLAS_BROWSER || "chromium";
if (
  browserName !== "chromium" &&
  browserName !== "firefox" &&
  browserName !== "webkit"
) {
  throw new Error("ATLAS_BROWSER must be chromium, firefox or webkit");
}

export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60000,
  use: {
    browserName,
    baseURL: process.env.BASE_URL || "http://127.0.0.1:3199",
    launchOptions: {
      executablePath:
        browserName === "chromium" && existsSync("/usr/bin/chromium")
          ? "/usr/bin/chromium"
          : undefined,
    },
  },
});
