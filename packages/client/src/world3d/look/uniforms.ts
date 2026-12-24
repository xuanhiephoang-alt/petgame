import { Color, Vector3 } from "three";

/** Uniforms shared by every material. The world writes the values each frame and never replaces the objects. */
export const look = {
  time: { value: 0 },
  /** x, z: direction times strength; y: phase of the gust. */
  wind: { value: new Vector3() },
  rimColor: { value: new Color("#ffdcaa") },
  rimStrength: { value: 0.55 },
};
