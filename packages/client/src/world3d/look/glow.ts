import { MeshBasicMaterial, type WebGLProgramParametersWithUniforms } from "three";
import { addFade, type FadeMode } from "./clay.ts";

export interface GlowOptions {
  key: string;
  /** Vertex colour is multiplied by this; above 1 it blooms where bloom is on. */
  strength?: number;
  fade?: FadeMode;
  extend?: (shader: WebGLProgramParametersWithUniforms) => void;
}

/** Things that shine by themselves: flames, crystals, lava. Not lit, so they keep their colour at night. */
export function glowMaterial(o: GlowOptions): MeshBasicMaterial {
  const fade = o.fade ?? "none";
  const material = new MeshBasicMaterial({ vertexColors: true });
  material.color.setScalar(o.strength ?? 1);
  if (fade === "uniform") material.userData.fade = { value: 1 };
  material.onBeforeCompile = (shader) => {
    addFade(material, shader, fade);
    o.extend?.(shader);
  };
  material.customProgramCacheKey = () => `glow:${o.key}:${fade}`;
  return material;
}
