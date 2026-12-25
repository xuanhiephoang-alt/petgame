// The scenes of `npm run shots3d` and its options (pure, tested by shots3dLib.test.mjs).

const DESKTOP = { viewport: { width: 1280, height: 720 } };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const PHONE_LAND = { ...PHONE, viewport: { width: 844, height: 390 } };

/** Where each picture is taken (world px), the time of day, and the camera (degrees) when it is not the usual one. */
export const SCENES = [
  { name: "meadow-noon", x: 3200, y: 2470, t: 0.3 },
  { name: "meadow-dusk", x: 3200, y: 2470, t: 0.68 },
  { name: "camp-night", x: 3200, y: 2400, t: 0.85 },
  { name: "forest", x: 2900, y: 2200, t: 0.3 },
  { name: "lake", x: 3730, y: 2130, t: 0.3 },
  { name: "swamp", x: 1878, y: 2440, t: 0.3 },
  { name: "swamp-night", x: 1878, y: 2440, t: 0.85 },
  { name: "desert", x: 3558, y: 3690, t: 0.58 },
  { name: "snow", x: 2941, y: 992, t: 0.3 },
  { name: "volcano-night", x: 4700, y: 2400, t: 0.85 },
  { name: "island", x: 911, y: 599, t: 0.3 },
  { name: "sky-low", x: 3200, y: 2470, t: 0.62, pitch: 16 },
  { name: "phone", x: 3200, y: 2400, t: 0.3, view: PHONE },
  { name: "phone-land", x: 3730, y: 2130, t: 0.3, view: PHONE_LAND },
];
export const QUALITIES = ["software", "low", "medium", "high"];
const PITCH = 48;

export function parseArgs3d(argv) {
  const out = { name: "3d-latest", only: SCENES.map((s) => s.name), qualities: ["medium"], build: true };
  const several = (flag, value, known) => {
    const list = (value ?? "").split(",").map((v) => v.trim()).filter(Boolean), bad = list.find((v) => !known.includes(v));
    if (bad !== undefined || !list.length) throw new Error(`${flag} needs some of ${known.join(", ")} (got "${bad ?? ""}")`);
    return list;
  };
  const degrees = (flag, value) => {
    if (!value || !Number.isFinite(Number(value))) throw new Error(`${flag} needs a number of degrees`);
    return Number(value);
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === "--no-build") {
      out.build = false;
      continue;
    }
    const value = argv[++i];
    if (flag === "--name") {
      if (!value || value.startsWith("--")) throw new Error("--name needs a name");
      out.name = value;
    } else if (flag === "--only") out.only = several(flag, value, SCENES.map((s) => s.name));
    else if (flag === "--quality") out.qualities = several(flag, value, QUALITIES);
    else if (flag === "--yaw" || flag === "--pitch") out[flag.slice(2)] = degrees(flag, value);
    else throw new Error(`Unknown option "${flag}"`);
  }
  return out;
}

/** The scenes asked for, grouped by screen: [browser context options, scenes with their camera][]. */
export function scenesOf({ only, yaw, pitch }) {
  const groups = new Map();
  for (const scene of SCENES) {
    if (!only.includes(scene.name)) continue;
    const view = scene.view ?? DESKTOP;
    if (!groups.has(view)) groups.set(view, []);
    groups.get(view).push({ ...scene, yaw: yaw ?? 0, pitch: pitch ?? scene.pitch ?? PITCH });
  }
  return [...groups];
}
