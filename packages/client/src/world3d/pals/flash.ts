import { Color, type WebGLProgramParametersWithUniforms } from "three";

/** Hit flash and wind-up glow of one pal, shared by all its materials. */
export interface Flash { amount: { value: number }; color: { value: Color } }

export const makeFlash = (): Flash => ({ amount: { value: 0 }, color: { value: new Color("#ffffff") } });

/** Mixes the flash over the finished colour, strongest along the outline so the shape stays readable. */
export function addFlash(shader: WebGLProgramParametersWithUniforms, flash: Flash, lit = true): void {
  shader.uniforms.uFlash = flash.amount;
  shader.uniforms.uFlashColor = flash.color;
  const edge = lit ? "(0.55 + 0.45 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 1.5))" : "0.6";
  shader.fragmentShader = `uniform float uFlash;\nuniform vec3 uFlashColor;\n${shader.fragmentShader}`
    .replace("#include <opaque_fragment>", `outgoingLight = mix(outgoingLight, uFlashColor * 1.15, uFlash * ${edge});\n#include <opaque_fragment>`);
}

/** Light that seems to pass through the soft body. Keeps pals bright and clear against the ground, also from their shaded side. Warm, or yellow would turn olive in the shade. */
export function addWarmth(shader: WebGLProgramParametersWithUniforms): void {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb * vec3(0.35, 0.30, 0.27) * min(1.0, uRimStrength * 1.8);\n#include <opaque_fragment>");
}
