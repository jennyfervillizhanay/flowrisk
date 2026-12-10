import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./frontend/tests",
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.TEST_WEB_URL ?? "http://127.0.0.1:5203",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  reporter: [["list"], ["html", { open: "never" }]],
});
