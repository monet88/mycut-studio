import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  projects: [
    { name: "unpackaged", testIgnore: /(?:^|[\\/])packaged-smoke\.spec\.ts$/ },
    { name: "packaged", testMatch: /(?:^|[\\/])packaged-smoke\.spec\.ts$/ },
  ],
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  outputDir: "test-results",
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],
});
