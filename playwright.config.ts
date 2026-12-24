import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3217);

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 3,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    // Uses the Chrome already on the machine, so there is no browser download.
    // Set E2E_CHANNEL=msedge to use Edge.
    channel: process.env.E2E_CHANNEL ?? "chrome",
    trace: "retain-on-failure",
    actionTimeout: 10_000,
  },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, channel: process.env.E2E_CHANNEL ?? "chrome" } }],
  webServer: {
    // The suite covers demo mode, so live credentials are blanked for this server.
    command: `npx next start -p ${port}`,
    url: `http://localhost:${port}/dashboard`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { ANTHROPIC_API_KEY: "", TRANSCRIPTION_API_KEY: "", NEON_AUTH_BASE_URL: "", NEON_AUTH_COOKIE_SECRET: "", NEON_DATA_API_URL: "" },
  },
});
