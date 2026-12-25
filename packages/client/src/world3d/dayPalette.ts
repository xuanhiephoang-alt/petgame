import { Color } from "three";

/** Light and air at one moment of the day. Colours are linear. */
export interface DayLook {
  /** The sun or the moon: colour, strength, height above the horizon and side it stands on (degrees; 0 south, 90 west, -90 east). */
  readonly sun: Color;
  sunPower: number;
  sunUp: number;
  sunSide: number;
  /** 1 while the light in the sky is the moon. */
  moon: number;
  /** Light from the sky above and from the ground below. */
  readonly sky: Color;
  readonly ground: Color;
  fillPower: number;
  readonly zenith: Color;
  readonly horizon: Color;
  /** What the haze turns into, and how much of it. */
  readonly haze: Color;
  hazeMix: number;
  exposure: number;
}

export const emptyDayLook = (): DayLook => ({
  sun: new Color(), sunPower: 0, sunUp: 45, sunSide: 0, moon: 0, sky: new Color(), ground: new Color(), fillPower: 1,
  zenith: new Color(), horizon: new Color(), haze: new Color(), hazeMix: 0, exposure: 1,
});

interface LightKey { t: number; color: Color; power: number; up: number; side: number; moon: number }
interface AirKey { t: number; sky: Color; ground: Color; fill: number; zenith: Color; horizon: Color; haze: Color; hazeMix: number; exposure: number }

const light = (t: number, color: string, power: number, up: number, side: number, moon = 0): LightKey => ({ t, color: new Color(color), power, up, side, moon });
const air = (t: number, sky: string, ground: string, fill: number, zenith: string, horizon: string, haze: string, hazeMix: number, exposure: number): AirKey =>
  ({ t, sky: new Color(sky), ground: new Color(ground), fill, zenith: new Color(zenith), horizon: new Color(horizon), haze: new Color(haze), hazeMix, exposure });

/** When the sun gives way to the moon and back: both are out then, so the light never swings across the sky. */
const SUNSET = 0.72, SUNRISE = 0.97;

/**
 * docs/design/3d.md, section 2.2, with a stronger, less red evening sun and a fuller night sky: tuned on pictures.
 * Two keys at one moment: the light changes places.
 */
const LIGHTS: readonly LightKey[] = [
  light(0, "#ffc08a", 1.9, 18, -90),
  light(0.08, "#ffe2b4", 2.5, 38, -45),
  light(0.3, "#fff0cf", 2.8, 58, 45),
  light(0.58, "#ffd79a", 2.6, 36, 90),
  light(0.68, "#ffbd88", 2.7, 14, 90),
  light(SUNSET, "#ff7a4c", 0, 7, 90),
  light(SUNSET, "#8fb0ff", 0, 44, -50, 1),
  light(0.76, "#8fb0ff", 0.75, 48, -45, 1),
  light(0.93, "#8fb0ff", 0.7, 40, 45, 1),
  light(SUNRISE, "#8fb0ff", 0, 36, 50, 1),
  light(SUNRISE, "#ffa878", 0, 8, -90),
  light(1, "#ffc08a", 1.9, 18, -90),
];

const DAWN = ["#bfd0f0", "#a98b72", 1.15, "#6e9ad6", "#ffd2a8", "#ffdcc0", 0.45, 1] as const;
const AIRS: readonly AirKey[] = [
  air(0, ...DAWN),
  air(0.08, "#cde6ff", "#a9a06a", 1.4, "#4fa3e6", "#cfeaf6", "#ffffff", 0, 1),
  air(0.3, "#d4ecff", "#b4a870", 1.55, "#3e97e4", "#c8e8f8", "#ffffff", 0, 1),
  air(0.58, "#c6dcfa", "#b79a66", 1.35, "#5a9cdc", "#f6e3c0", "#ffe3b5", 0.25, 1),
  air(0.68, "#b4aee6", "#a87a64", 1.45, "#5b5fa8", "#ffb079", "#ffb48a", 0.6, 1.02),
  air(0.76, "#5b74c8", "#3a4468", 1.08, "#111c46", "#33467e", "#2a3a6e", 0.88, 1.12),
  air(0.93, "#5b74c8", "#3a4468", 1.08, "#152250", "#3e4f86", "#30406f", 0.85, 1.12),
  air(1, ...DAWN),
];

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Index of the key that starts the stretch `t` is in. */
function stretch(keys: readonly { t: number }[], t: number): number {
  let i = keys.length - 2;
  while (i > 0 && keys[i].t > t) i--;
  return i;
}

/** Writes the light and air at time of day `t` (0..1, wraps around). */
export function dayAt(t: number, out: DayLook): DayLook {
  const at = ((t % 1) + 1) % 1;
  let i = stretch(LIGHTS, at);
  const l0 = LIGHTS[i], l1 = LIGHTS[i + 1], l = l1.t > l0.t ? (at - l0.t) / (l1.t - l0.t) : 0;
  out.sun.lerpColors(l0.color, l1.color, l);
  out.sunPower = mix(l0.power, l1.power, l);
  out.sunUp = mix(l0.up, l1.up, l);
  out.sunSide = mix(l0.side, l1.side, l);
  out.moon = l0.moon;
  i = stretch(AIRS, at);
  const a0 = AIRS[i], a1 = AIRS[i + 1], a = (at - a0.t) / (a1.t - a0.t);
  out.sky.lerpColors(a0.sky, a1.sky, a);
  out.ground.lerpColors(a0.ground, a1.ground, a);
  out.fillPower = mix(a0.fill, a1.fill, a);
  out.zenith.lerpColors(a0.zenith, a1.zenith, a);
  out.horizon.lerpColors(a0.horizon, a1.horizon, a);
  out.haze.lerpColors(a0.haze, a1.haze, a);
  out.hazeMix = mix(a0.hazeMix, a1.hazeMix, a);
  out.exposure = mix(a0.exposure, a1.exposure, a);
  return out;
}

/** The light turns in steps this large (degrees), so the edges of shadows do not crawl all the time. */
const TURN_STEP = 0.25;

/** Unit vector toward the sun or the moon, in steps. */
export function sunDirection(look: DayLook, out: { x: number; y: number; z: number }): void {
  const up = (Math.round(look.sunUp / TURN_STEP) * TURN_STEP * Math.PI) / 180, side = (Math.round(look.sunSide / TURN_STEP) * TURN_STEP * Math.PI) / 180;
  out.x = -Math.sin(side) * Math.cos(up);
  out.y = Math.sin(up);
  out.z = Math.cos(side) * Math.cos(up);
}
