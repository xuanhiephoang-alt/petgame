import { defineConfig, devices } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { chromiumLaunchOptions } from "./scripts/chromium.mjs";

export default defineConfig({
  testDir: "tests/e2e",
  // vitest runs tests/e2e/*.test.ts (pure helpers); Playwright runs the specs only.
  testMatch: "**/*.spec.ts",
  // Headless Chromium renders WebGL in software, so the game loads slowly.
  timeout: 180_000,
  use: {
    // The built client, served by the game server like `npm run play`; same as SERVER in tests/e2e/helpers.ts.
    baseURL: "http://localhost:2567",
    ...devices["Desktop Chrome"],
    // Chromium to start: the cloud container's preinstalled one if present; PETGAME_CHROMIUM overrides (scripts/chromium.mjs).
    launchOptions: chromiumLaunchOptions(),
    // The build registers a service worker (src/pwa/register.ts). Blocking it keeps page.route seeing every request
    // (a worker's answers do not pass through it) and the measurements free of a worker.
    // tests/e2e/pwa.spec.ts turns it back on for its own contexts.
    serviceWorkers: "block",
  },
  webServer: {
    // The build runs before any page is open, and the server on 2567 serves the build of the current working tree.
    // There is no Vite dev server (T16): it may reload a page right after `load` (a source of the T1 flake), and the
    // build is what players get.
    command: "npm run build && npm run start --workspace=@petgame/server",
    port: 2567,
    timeout: 180_000,
    // Enables test-only messages such as debug:spawnPal.
    // The world caps are lifted: e2e opens many worlds from one address (127.0.0.1) within a minute and each lives
    // 60 s. The caps themselves are tested in packages/server/src/worldLimits.test.ts. The IPv6 /48 cap is lifted
    // too: the browser may reach localhost over ::1, which is one /48 block (0:0:0::/48).
    env: {
      // The build just made, whatever CLIENT_DIST the shell has (packages/server/src/index.ts reads it); absolute, as the
      // server starts in packages/server.
      CLIENT_DIST: fileURLToPath(new URL("./packages/client/dist", import.meta.url)),
      PETGAME_DEBUG: "1",
      PETGAME_DB: ":memory:",
      PETGAME_MAX_WORLDS: "1000",
      PETGAME_MAX_WORLDS_PER_ADDRESS: "1000",
      PETGAME_MAX_WORLDS_PER_NETWORK: "1000",
    },
    reuseExistingServer: false,
  },
});
