import { defineConfig } from "@playwright/test";

/**
 * E2E smoke tests. They run against an isolated database (default
 * business_manager_e2e on localhost) served by a dev server on port 3100.
 * Override with E2E_DATABASE_URL if your Postgres differs.
 */
const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/business_manager_e2e";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
  },
  globalSetup: "./e2e/global-setup",
  webServer: {
    command: "npm run dev -- -p 3100",
    url: "http://localhost:3100/login",
    reuseExistingServer: true,
    timeout: 180_000,
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      DIRECT_URL: E2E_DATABASE_URL,
    },
  },
});
