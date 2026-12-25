import type { ModelSpec } from "../lib/index.ts";
import type { Plan } from "./plans.ts";

/** Colours and proportions of the eyes; read by the client (EyeLook in world3d/look/eye.ts). */
export interface EyeStyle {
  top: string; bottom: string; ring: string; pupil: string; white: string; lash: string; lid: string;
  iris: [number, number]; pupilSize?: number; inward?: number; aspect?: number; line?: number; rest?: [number, number]; glow?: number;
}

/** One creature: its model and what the client needs to know to move it. */
export interface PalModel {
  id: string;
  plan: Plan;
  spec: ModelSpec;
  eye: EyeStyle;
  /** Half width on the ground (of a creature one unit tall), for its round shadow. */
  radius: number;
  /** Its largest colour areas, checked against the drawing by `npm run models:sheet`. */
  palette: Record<string, string>;
}
