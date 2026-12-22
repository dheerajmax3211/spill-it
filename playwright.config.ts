import { defineConfig, devices } from "@playwright/test";
import { BASE, DIST, PORT } from "./e2e/support/env";

/**
 * End-to-end tests against the real app, real local Supabase and real audio conversion.
 * One worker: the test clock belongs to the server, so tests take turns with it.
 */
export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  // A test that only passes the second time is a bug to look into, not a pass.
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: BASE,
    actionTimeout: 15_000,
    navigationTimeout: 60_000,
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /webkit\.spec/,
      use: {
        ...devices["Pixel 7"],
        // The full browser, not the headless shell: only it has microphones and a share sheet.
        channel: "chromium",
        launchOptions: { args: ["--use-fake-device-for-media-stream"] },
      },
    },
    { name: "webkit", testMatch: /webkit\.spec/, use: { ...devices["iPhone 14"] } },
  ],
  webServer: {
    command: "node e2e/server.mjs dev",
    url: `${BASE}/api/test/clock`,
    env: { PORT: String(PORT), NEXT_DIST_DIR: DIST },
    timeout: 600_000,
    reuseExistingServer: process.env.QA_REUSE === "1",
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    stdout: "ignore",
    stderr: "pipe",
  },
});
