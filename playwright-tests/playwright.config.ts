import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/tests",
  workers: 1,
  reporter: "list",
  use: { trace: "retain-on-failure" },
});
