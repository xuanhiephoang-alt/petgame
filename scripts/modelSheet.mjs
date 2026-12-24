/**
 * Pictures of the 3D pals next to their drawings: `npm run models:sheet -- [--only emberpup,voltmouse] [--lineup] [--look]`.
 *
 * Writes shots/models/<id>.png and report.json (outline overlap, colour difference, triangles, bytes).
 * --lineup also writes lineup-noon.png, lineup-night.png and lineup-game.png of the chosen pals.
 * --look also writes first-look.png (the chosen pals together, sharp) and compare.png (each beside its drawing).
 * Starts its own Vite on port 5199, or uses one already running there. No game server needed.
 */
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { chromiumLaunchOptions } from "./chromium.mjs";
import { bestOverlap, compareColors, misses, parseArgs } from "./modelSheetLib.mjs";
import { PALS } from "../tools/models/pals/index.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(ROOT, "shots/models");
const PORT = 5199, URL_BASE = `http://localhost:${PORT}`;
const DRAWINGS = join(ROOT, "packages/client/public/assets/pals");

const options = parseArgs(process.argv.slice(2), PALS.map((p) => p.id));
const drawings = JSON.parse(readFileSync(join(DRAWINGS, "index.json"), "utf8"));
const models = JSON.parse(readFileSync(join(ROOT, "packages/client/public/assets/models/pals/index.json"), "utf8"));
mkdirSync(OUT, { recursive: true });

const running = await fetch(`${URL_BASE}/models.html`).then((r) => r.ok, () => false);
const vite = running ? undefined : await createServer({ root: join(ROOT, "packages/client"), server: { port: PORT, strictPort: true }, logLevel: "warn" });
await vite?.listen();
const browser = await chromium.launch(chromiumLaunchOptions());

/** The studio page at a pixel density. */
async function studio(dpr) {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 }, deviceScaleFactor: dpr });
  page.on("pageerror", (e) => console.error("page:", e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/404|Failed to load/.test(m.text())) console.error("page:", m.text().slice(0, 600));
  });
  await page.goto(`${URL_BASE}/models.html?studio=1&dpr=${dpr}`);
  await page.waitForFunction("window.__models?.ready", null, { timeout: 60_000 });
  return page;
}
const shoot = (page, shot) => page.evaluate((o) => window.__models.capture(o), shot);

/** One cell of the drawing at 256 px per model height, feet on the lower edge of a CELL×CELL picture. */
const CELL = 340, FLOOR = 40;
const drawingCell = (page, id, view) => {
  const entry = drawings[id];
  // The boss and the sheets with one side view: take what there is, mirrored when it is the other side.
  const index = entry.views.indexOf(view), other = entry.views.indexOf(view === "right" ? "left" : "right");
  return page.evaluate(async ({ url, n, at, flip, feet, CELL, FLOOR }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: CELL, height: CELL }), c = canvas.getContext("2d");
    const w = image.width / n, h = image.height;
    const probe = Object.assign(document.createElement("canvas"), { width: Math.floor(w), height: h }), p = probe.getContext("2d", { willReadFrequently: true });
    // The front view sets the scale: from its top to the feet is one model height.
    p.drawImage(image, 0, 0);
    const pixels = p.getImageData(0, 0, probe.width, h).data;
    let top = 0;
    while (top < h && !pixels.subarray(top * probe.width * 4, (top + 1) * probe.width * 4).some((v, i) => i % 4 === 3 && v >= 128)) top++;
    const k = 256 / (h * feet - top);
    c.translate(CELL / 2, CELL - FLOOR);
    if (flip) c.scale(-1, 1);
    c.drawImage(image, Math.round(at * w), 0, Math.floor(w), h, (-w * k) / 2, -h * feet * k, Math.floor(w) * k, h * k);
    return canvas.toDataURL();
  }, { url: `${URL_BASE}/assets/pals/${entry.file}`, n: entry.views.length, at: index >= 0 ? index : other, flip: index < 0, feet: entry.feet ?? 1, CELL, FLOOR });
};

/** Raw pixels of a data URL. */
async function pixels(page, url) {
  const { width, height, data } = await page.evaluate(async (u) => {
    const image = new Image();
    image.src = u;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }), c = canvas.getContext("2d");
    c.drawImage(image, 0, 0);
    const bytes = c.getImageData(0, 0, image.width, image.height).data;
    let text = "";
    for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { width: image.width, height: image.height, data: btoa(text) };
  }, url);
  return { width, height, data: new Uint8Array(Buffer.from(data, "base64")) };
}

/** Lays pictures out in rows and saves them as one PNG. */
async function sheet(file, rows, { dpr = 1, title = "", background = "#7c877e" } = {}) {
  const page = await browser.newPage({ viewport: { width: 200, height: 200 }, deviceScaleFactor: dpr });
  const cell = (c) => `<figure><img src="${c.url}" style="width:${c.width}px;height:${c.height}px">${c.label ? `<figcaption>${c.label}</figcaption>` : ""}</figure>`;
  await page.setContent(`<style>
    body{margin:0;padding:10px;width:max-content;background:${background};font:13px system-ui,sans-serif;color:#fff}
    .row{display:flex;gap:6px;margin-bottom:6px} figure{margin:0;position:relative} img{display:block;border-radius:6px}
    figcaption{position:absolute;left:7px;top:5px;text-shadow:0 1px 2px #000a} h1{font-size:16px;margin:0 0 8px}
  </style>${title ? `<h1>${title}</h1>` : ""}${rows.map((r) => `<div class="row">${r.map(cell).join("")}</div>`).join("")}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.locator("body").screenshot({ path: file });
  await page.close();
}

const VIEWS = [["front", 0], ["right", 90], ["back", 180]];
const reportFile = join(OUT, "report.json");
const report = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, "utf8")) : {};
const page = await studio(1);
let failed = false;

for (const id of options.only) {
  const pal = PALS.find((p) => p.id === id);
  const names = await page.evaluate((i) => window.__models.meshes(i), id);
  if (!names.length) throw new Error(`${id} shows its stand-in: run npm run models -- --only ${id}`);
  const entry = { iou: {}, colors: {}, tris: models[id].tris, bytes: models[id].bytes, calls: (await page.evaluate((i) => window.__models.stats(i, 0), id)).calls };
  const top = [], middle = [];
  for (const [view, yaw] of VIEWS) {
    const flat = await shoot(page, { id, yaw, view: "flat", width: CELL, height: CELL, floor: FLOOR });
    middle.push({ url: flat, width: CELL, height: CELL, label: `model, ${view}` });
    if (!drawings[id]) continue;
    const drawing = await drawingCell(page, id, view);
    const a = await pixels(page, drawing), b = await pixels(page, flat);
    const found = bestOverlap(a, b, 26, pal.plan === "float" || pal.plan === "flyer" ? 36 : 0);
    const name = view === "right" ? "side" : view;
    entry.iou[name] = Math.round(found.iou * 1000) / 1000;
    entry.colors[name] = compareColors(a, b, found, pal.palette);
    top.push({ url: drawing, width: CELL, height: CELL, label: `drawing, ${view} · overlap ${entry.iou[name]}` });
  }
  const small = { width: 300, height: 300 }, more = [];
  const add = async (label, shot) => more.push({ url: await shoot(page, { id, ...small, yaw: 32, pitch: 14, ...shot }), ...small, label });
  await add("three quarters", {});
  await add("from behind", { yaw: 150, pitch: 20 });
  await add("from above", { yaw: -30, pitch: 50 });
  await add("night", { light: "night" });
  await add("lod1", { lod: 1 });
  for (const [clip, times] of [["walk", [0.1, 0.4]], ["run", [0.2, 0.7]], ["bite", [0.45, 0.75]], ["stomp", [0.7]], ["cast", [0.6]], ["hurt", [0.35]], ["dizzy", [0.5]], ["sleep", [0.5]], ["cheer", [0.5]], ["ko", [1]], ["jump", [0.5]]]) {
    for (const t of times) await add(`${clip} ${t}`, { clip, t, span: 1.7 });
  }
  const game = await shoot(page, { id, yaw: 25, pitch: 48, view: "game", width: 340, height: 340, scale: "game", span: 4.1 });
  middle.push({ url: game, width: CELL, height: CELL, label: "game camera, game size" });
  const rows = [top, middle];
  for (let i = 0; i < more.length; i += 5) rows.push(more.slice(i, i + 5));
  await sheet(join(OUT, `${id}.png`), rows, { title: `${id} · ${entry.tris.join(" / ")} triangles · ${(entry.bytes / 1024).toFixed(1)} kB` });
  report[id] = entry;
  const wrong = drawings[id] ? misses(entry) : [];
  if (wrong.length) failed = true;
  const colors = Object.entries(entry.colors).flatMap(([view, areas]) => Object.entries(areas).map(([n, a]) => `${n}/${view} ${a.deltaE}`)).join(", ");
  console.log(`${id}: overlap front ${entry.iou.front}, side ${entry.iou.side}, back ${entry.iou.back}; ΔE ${colors}${wrong.length ? `\n  MISSES: ${wrong.join("; ")}` : ""}`);
}
writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);

if (options.lineup) {
  const ids = options.only, width = Math.min(2000, ids.length * 190 + 100);
  const line = { id: ids, yaw: ids.map(() => 22), pitch: 14, width, height: 420, gap: 2, scale: "game", span: Math.max(3, (ids.length * 2 + 1) * (420 / width)) };
  for (const light of ["noon", "night"]) await sheet(join(OUT, `lineup-${light}.png`), [[{ url: await shoot(page, { ...line, light }), width, height: 420 }]]);
  await sheet(join(OUT, "lineup-game.png"), [[{ url: await shoot(page, { ...line, view: "game", pitch: 48, width: 1280, height: 400, span: 4.9 }), width: 1280, height: 400 }]]);
}

if (options.look) {
  const sharp = await studio(2), ids = options.only;
  const turn = ids.map((_, i) => 24 - (48 * i) / Math.max(1, ids.length - 1));
  const width = 1280, height = 560;
  const url = await shoot(sharp, { id: ids, yaw: turn, pitch: 11, width, height, gap: 1.12, span: (ids.length * 1.12 + 0.3) * (height / width), middle: 0.52, scale: "same", backdrop: "#bfe3c4" });
  writeFileSync(join(OUT, "first-look.png"), Buffer.from(url.split(",")[1], "base64"));
  const rows = [];
  for (const id of ids) {
    const big = { width: 400, height: 400 };
    const at = (yaw, pitch = 6) => shoot(sharp, { id, yaw, pitch, ...big, span: 1.4, backdrop: "#d8e8dc" });
    rows.push([
      { url: await drawingCell(sharp, id, "front"), ...big, label: `${id}: bản 2D` }, { url: await at(0), ...big, label: "3D, trước" }, { url: await at(35, 12), ...big, label: "3D, chéo" },
      { url: await drawingCell(sharp, id, "right"), ...big, label: "bản 2D, bên" }, { url: await at(90), ...big, label: "3D, bên" },
    ]);
  }
  await sheet(join(OUT, "compare.png"), rows, { background: "#8fa598" });
}

await browser.close();
await vite?.close();
console.log(`Pictures in ${OUT}${failed ? " (limits missed, see above)" : ""}`);
