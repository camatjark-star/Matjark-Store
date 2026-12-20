import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e-independent",
  workers: 1,
  timeout: 30_000,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:3222" },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "node e2e-independent/server.cjs",
    url: "http://127.0.0.1:3222/",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
