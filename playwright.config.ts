import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 35000,
  workers: 1,
  expect: { timeout: 5000 },
  use: {
    baseURL: "http://127.0.0.1:48326",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    channel: process.env.CI ? "chromium" : "msedge",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 48326 --strictPort",
    url: "http://127.0.0.1:48326",
    reuseExistingServer: !process.env.CI,
  },
});
