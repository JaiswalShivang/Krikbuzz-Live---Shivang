import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./scripts/certify",
  testMatch: /.*\.spec\.ts/,
  timeout: 45000,
  retries: 0,
  use: {
    channel: "chrome",
    headless: true,
  },
});
