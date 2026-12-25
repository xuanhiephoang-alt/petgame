// The 14 pictures the 3D world is judged by (docs/design/3d.md, 8.1), shot in the real game with ?3d=1, with what each
// frame cost. Everyone stands still and the wild pals around are cleared away.
// Usage: npm run shots3d -- --name d2b-1    → shots/d2b-1/<scene>-<quality>.png + report.json
//        --only meadow-noon,lake           → just those scenes
//        --quality software|low|medium|high (several separated by commas; default medium)
//        --yaw 135 --pitch 30              → turn the camera (degrees) in every scene
//        --no-build                        → skip the client build
//        PETGAME_CHROMIUM=<path>|playwright → choose the browser, same as e2e (scripts/chromium.mjs)
import { spawn, spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join as joinPath } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { chromiumLaunchOptions } from "./chromium.mjs";
import { NO_SW, dress, join, run, send, settle, sleep, startRun } from "./shotsPage.mjs";
import { parseArgs3d, scenesOf } from "./shots3dLib.mjs";

let options;
try {
  options = parseArgs3d(process.argv.slice(2));
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
const launchOptions = chromiumLaunchOptions();
const PORT = 2598;
const ORIGIN = `http://localhost:${PORT}`;
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
/** How far around the player the wild pals are cleared (px): farther than the haze lets anyone see. */
const CLEAR = 1500;

let server;
process.on("exit", () => server?.kill());
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));

async function startServer() {
  server = spawn(process.execPath, ["--import", "tsx", "packages/server/src/index.ts"], {
    env: {
      ...process.env,
      PORT: String(PORT), PETGAME_DEBUG: "1", PETGAME_DB: ":memory:", PETGAME_MAX_WORLDS_PER_ADDRESS: "1000", PETGAME_MAX_WORLDS_PER_NETWORK: "1000",
      CLIENT_DIST: fileURLToPath(new URL("../packages/client/dist", import.meta.url)),
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${ORIGIN}/healthz`).then((r) => r.ok, () => false)) return;
    if (server.exitCode !== null) break;
    await sleep(500);
  }
  throw new Error("the server did not start");
}

/** Mean brightness (0..255) of a picture, and of its top quarter, where no lamp reaches. */
const brightness = (page, png) => page.evaluate(async (data) => {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height), c = canvas.getContext("2d");
  c.drawImage(image, 0, 0);
  const mean = (height) => {
    const p = c.getImageData(0, 0, image.width, height).data;
    let sum = 0;
    for (let i = 0; i < p.length; i += 4) sum += 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2];
    return Math.round((sum / p.length) * 40) / 10;
  };
  return { mean: mean(image.height), top: mean(Math.floor(image.height / 4)) };
}, png.toString("base64"));

async function shoot(page, scene, quality) {
  const file = `${scene.name}-${quality}`;
  await send(page, "debug:setTime", { t: scene.t });
  await send(page, "debug:teleport", { x: scene.x, y: scene.y });
  await sleep(300); // the clearing is around where the server has me
  await send(page, "debug:clearPals", { radius: CLEAR });
  await settle(page, { toasts: "any" }, 180000);
  await page.evaluate(([yaw, pitch]) => {
    const { rig } = window.__petgame.game.stage;
    rig.yaw = (yaw * Math.PI) / 180;
    rig.pitch = (pitch * Math.PI) / 180;
  }, [scene.yaw, scene.pitch]);
  // The air of a land comes in slowly.
  await page.waitForFunction((from) => window.__petgame.game.frames > from + 45, await page.evaluate(() => window.__petgame.game.frames), { timeout: 300000, polling: 200 });
  // The same time of day in every run, however long that took.
  await send(page, "debug:setTime", { t: scene.t });
  const cost = await page.evaluate(() => new Promise((done) => {
    const { game } = window.__petgame, frames = game.frames, start = performance.now();
    const check = () => {
      const seen = game.frames - frames;
      if (seen < 12) return void setTimeout(check, 20);
      const ms = Math.round((performance.now() - start) / seen), { view } = game.debugInfo(), { geometries, textures } = game.stage.renderer.info.memory;
      game.stage.app.ticker.stop();
      done({ calls: view.calls, triangles: view.triangles, geometries, textures, ms });
    };
    check();
  }));
  const png = await page.screenshot();
  await page.addStyleTag({ content: "html.bare .hud, html.bare .labels { visibility: hidden; }" });
  await page.evaluate(() => document.documentElement.classList.add("bare"));
  const light = await brightness(page, await page.screenshot());
  await page.evaluate(() => {
    document.documentElement.classList.remove("bare");
    window.__petgame.game.stage.app.ticker.start();
  });
  writeFileSync(joinPath(run.out, `${file}.png`), png);
  const row = { file, quality, ...cost, brightness: light.mean, brightnessTop: light.top };
  run.report.push(row);
  console.log(JSON.stringify(row));
}

let failed = 0;
let browser;
try {
  if (options.build && spawnSync(npm, ["run", "build"], { stdio: "inherit", shell: process.platform === "win32" }).status !== 0) throw new Error("the client build failed");
  await startServer();
  browser = await chromium.launch(launchOptions);
  startRun(ORIGIN, joinPath("shots", options.name));
  for (const quality of options.qualities) {
    for (const [view, scenes] of scenesOf(options)) {
      const context = await browser.newContext({ ...NO_SW, ...view });
      run.url = `${ORIGIN}/?3d=1&quality=${quality}`;
      const page = await join(context, "Shots");
      page.on("pageerror", (err) => { failed++; console.error("page error:", err.message); });
      page.on("console", (m) => { if (m.type() === "error") { failed++; console.error("console:", m.text()); } });
      await dress(page);
      for (const scene of scenes) {
        try {
          await shoot(page, scene, quality);
        } catch (err) {
          failed++;
          console.error(`${scene.name} (${quality}): ${err?.message ?? err}`);
          await page.evaluate(() => window.__petgame.game.stage.app.ticker.start());
        }
      }
      await context.close();
    }
  }
  writeFileSync(joinPath(run.out, "report.json"), JSON.stringify(run.report, null, 2));
  console.log(`Saved ${run.report.length} shots to ${run.out}/`);
} catch (err) {
  failed++;
  console.error(err?.stack ?? err);
} finally {
  await browser?.close().catch(() => {});
}
process.exit(failed ? 1 : 0);
