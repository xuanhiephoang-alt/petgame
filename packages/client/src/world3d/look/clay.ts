import { MeshLambertMaterial, MeshStandardMaterial, type Material, type WebGLProgramParametersWithUniforms } from "three";
import { look } from "./uniforms.ts";

export type Shading = "standard" | "lambert";
let shading: Shading = "standard";

/** Chosen once when the world is made, by quality level, before the first material exists. */
export function setShading(mode: Shading): void {
  shading = mode;
}

export type FadeMode = "none" | "uniform" | "instance";

export interface ClayOptions {
  /** Names the shader program: the same key must always mean the same `extend`. */
  key: string;
  roughness?: number;
  /** Dissolves in a 4×4 dot pattern: by one uniform (setFade) or by the instanced attribute `aFade`. */
  fade?: FadeMode;
  /** Further changes to the shader, after ours. */
  extend?: (shader: WebGLProgramParametersWithUniforms) => void;
}

/** Ordered dots instead of blending: no sorting, and it still writes depth and casts shadows. */
const BAYER = /* glsl */ `
float bayer4(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  int n = i.x + i.y * 4;
  int v = n == 0 ? 0 : n == 1 ? 8 : n == 2 ? 2 : n == 3 ? 10 : n == 4 ? 12 : n == 5 ? 4 : n == 6 ? 14 : n == 7 ? 6
    : n == 8 ? 3 : n == 9 ? 11 : n == 10 ? 1 : n == 11 ? 9 : n == 12 ? 15 : n == 13 ? 7 : n == 14 ? 13 : 5;
  return (float(v) + 0.5) / 16.0;
}
`;

/** Adds the dissolve to a shader made from one of Three.js's own materials. */
export function addFade(material: Material, shader: WebGLProgramParametersWithUniforms, fade: FadeMode): void {
  if (fade === "none") return;
  if (fade === "uniform") {
    shader.uniforms.uFade = material.userData.fade as { value: number };
    shader.fragmentShader = `uniform float uFade;\n${BAYER}${shader.fragmentShader}`;
  } else {
    shader.vertexShader = `attribute float aFade;\nvarying float uFade;\n${shader.vertexShader}`
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nuFade = aFade;");
    shader.fragmentShader = `varying float uFade;\n${BAYER}${shader.fragmentShader}`;
  }
  shader.fragmentShader = shader.fragmentShader.replace("#include <clipping_planes_fragment>",
    "if (uFade < 0.999 && bayer4(gl_FragCoord.xy) > uFade) discard;\n#include <clipping_planes_fragment>");
}

/** How solid a material with `fade: "uniform"` is, 0..1. */
export function setFade(material: Material, opacity: number): void {
  const fade = material.userData.fade as { value: number } | undefined;
  if (fade) fade.value = opacity;
}

/**
 * The soft clay everything is made of: vertex colours, a warm rim of light
 * along the upper outline, and a hint of light passing through.
 */
export function clayMaterial(o: ClayOptions): MeshStandardMaterial | MeshLambertMaterial {
  const fade = o.fade ?? "none", mode = shading;
  const material = mode === "standard"
    ? new MeshStandardMaterial({ vertexColors: true, roughness: o.roughness ?? 0.78 })
    : new MeshLambertMaterial({ vertexColors: true });
  if (fade === "uniform") material.userData.fade = { value: 1 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = look.rimColor;
    shader.uniforms.uRimStrength = look.rimStrength;
    shader.fragmentShader = `uniform vec3 uRimColor;\nuniform float uRimStrength;\n${shader.fragmentShader}`
      .replace("#include <opaque_fragment>", /* glsl */ `
        float rimEdge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        vec3 rimUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        outgoingLight += rimEdge * (0.25 + 0.75 * saturate(dot(normal, rimUp))) * uRimColor * uRimStrength * (diffuseColor.rgb * 0.6 + 0.4);
        outgoingLight += diffuseColor.rgb * diffuseColor.rgb * 0.10 * min(1.0, uRimStrength * 2.0);
        #include <opaque_fragment>`);
    addFade(material, shader, fade);
    o.extend?.(shader);
  };
  material.customProgramCacheKey = () => `clay:${o.key}:${mode}:${fade}`;
  return material;
}
