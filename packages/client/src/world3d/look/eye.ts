import { Color, Vector2, type MeshLambertMaterial, type MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from "three";
import { clayMaterial, type FadeMode } from "./clay.ts";

/** Colours and proportions of a creature's eyes. Lengths are fractions of the eye's half size. */
export interface EyeLook {
  /** Iris at the top (dark) and at the bottom (light), the ring around it, and the pupil. */
  top: string; bottom: string; ring: string; pupil: string;
  white: string;
  /** Upper lash line and the line of the closed eye. */
  lash: string;
  /** Skin that closes over the eye. */
  lid: string;
  /** Half width and half height of the iris. */
  iris: [number, number];
  /** Half size of the pupil relative to the iris. */
  pupilSize?: number;
  /** How far the irises sit towards the nose. */
  inward?: number;
  /** Width over height of the eye, to keep the highlights round. */
  aspect?: number;
  /** Thickness of the lash line at the top. */
  line?: number;
  /** How the lids rest while it is awake: how far closed (0..1), and their slant as in EyeState.mood. */
  rest?: [number, number];
  /** Light of its own in the iris, 0..1. */
  glow?: number;
}

/** Live state of a pair of eyes, written every frame. */
export interface EyeState {
  /** 0 open, 1 closed. */
  closed: { value: number };
  /** Closed eyes curve down (0, asleep) or up (1, happy). */
  happy: { value: number };
  /** Slant of the lids: -1 fierce (inner corners down) to 1 weary (outer corners down). Shows once they are partly closed. */
  mood: { value: number };
  /** Where the irises look: x to the creature's left, y up, about -0.15..0.15. */
  gaze: { value: Vector2 };
}

export const DEFAULT_EYE: EyeLook = {
  top: "#2a120e", bottom: "#a8562a", ring: "#1c0b0a", pupil: "#120606", white: "#fffaf2", lash: "#2b1210", lid: "#e8b080", iris: [0.84, 0.9],
};

/**
 * Eyes are drawn by the shader on a small dome (uv -1..1): sharp at any size,
 * able to look around and to blink with a real lid.
 */
export function eyeMaterial(
  o: EyeLook, fade: FadeMode = "none", extend?: (shader: WebGLProgramParametersWithUniforms) => void, key = "",
): { material: MeshStandardMaterial | MeshLambertMaterial; state: EyeState } {
  const state: EyeState = { closed: { value: 0 }, happy: { value: 0 }, mood: { value: 0 }, gaze: { value: new Vector2() } };
  const color = (hex: string): { value: Color } => ({ value: new Color(hex) });
  const uniforms = {
    uTop: color(o.top), uBottom: color(o.bottom), uRing: color(o.ring), uPupil: color(o.pupil), uWhite: color(o.white),
    uLash: color(o.lash), uLid: color(o.lid),
    uIris: { value: new Vector2(...o.iris) },
    uShape: { value: new Vector2(o.pupilSize ?? 0.56, o.inward ?? 0) },
    uAspect: { value: o.aspect ?? 0.8 }, uLine: { value: o.line ?? 0.16 },
    uRest: { value: new Vector2(...(o.rest ?? [0, 0])) }, uGlow: { value: o.glow ?? 0 },
    uClosed: state.closed, uHappy: state.happy, uMood: state.mood, uGaze: state.gaze,
  };
  const material = clayMaterial({
    key: `eye${key}`, fade, roughness: 0.6,
    extend: (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = `attribute vec3 color;\nvarying vec2 vEye;\nvarying float vSide;\n${shader.vertexShader}`
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvEye = uv;\nvSide = color.r > 0.5 ? 1.0 : -1.0;");
      shader.fragmentShader = /* glsl */ `
        varying vec2 vEye; varying float vSide;
        uniform vec3 uTop, uBottom, uRing, uPupil, uWhite, uLash, uLid;
        uniform vec2 uIris, uShape, uGaze, uRest; uniform float uAspect, uLine, uClosed, uHappy, uMood, uGlow;
        float eyeLid = 0.0, eyeShine = 0.0, eyeLight = 0.0;
        float inside(float d) { float w = fwidth(d) * 0.8 + 1e-4; return 1.0 - smoothstep(-w, w, d); }
        float oval(vec2 p, vec2 c, vec2 r) { return (length((p - c) / r) - 1.0) * min(r.x, r.y); }
        ${shader.fragmentShader}`
        .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        {
          vec2 p = vEye;
          vec2 at = uGaze + vec2(-vSide * uShape.y, -0.03);
          vec2 q = (p - at) / uIris;
          vec3 c = uWhite * mix(vec3(0.80, 0.80, 0.90), vec3(1.0), 1.0 - smoothstep(0.1, 0.95, p.y));
          float iris = inside(oval(p, at, uIris));
          vec3 disc = mix(uBottom, uTop, smoothstep(-0.78, 0.22, q.y));
          // A lighter crescent low in the iris gives depth.
          disc += uBottom * 0.55 * (1.0 - smoothstep(0.0, 0.30, abs(length(q - vec2(0.0, 0.06)) - 0.74))) * (1.0 - smoothstep(-0.7, -0.05, q.y));
          disc = mix(disc, uRing, smoothstep(0.80, 0.97, length(q)) * 0.9);
          disc = mix(disc, uPupil, inside(oval(q, vec2(0.0, 0.10), vec2(uShape.x * 0.92, uShape.x))) * 0.92);
          c = mix(c, disc, iris);
          eyeLight = uGlow * iris * (1.0 - smoothstep(0.7, 0.98, length(q)));
          vec2 round1 = vec2(0.25 / uAspect, 0.25), round2 = vec2(0.115 / uAspect, 0.115);
          eyeShine = max(inside(oval(p, uGaze * 0.5 + vec2(-0.27, 0.36), round1)), 0.92 * inside(oval(p, uGaze * 0.5 + vec2(0.30, -0.40), round2)));
          c = mix(c, vec3(1.0), eyeShine);
          float edge = length(p);
          float lineAt = 1.0 - uLine * (0.30 + 0.70 * smoothstep(-0.55, 0.75, p.y));
          c = mix(c, uLash, smoothstep(lineAt - 0.03, lineAt + 0.03, edge));
          // Both lids meet on one curve: a bowl when asleep, an arch when happy.
          float meet = mix(-0.42 + 0.42 * p.x * p.x, 0.18 - 0.62 * p.x * p.x, uHappy);
          // On the way there the upper lid is arched and slants with the mood.
          float shut = max(uClosed, uRest.x), mood = min(uMood, uRest.y) + max(uMood, 0.0);
          float partly = shut * (1.0 - shut) * 4.0;
          float upper = mix(1.25, meet, shut) - partly * (0.30 * p.x * p.x + 0.34 * mood * vSide * p.x);
          float lower = mix(-1.25, meet, smoothstep(0.35, 1.0, shut));
          eyeLid = max(1.0 - inside(p.y - upper), 1.0 - inside(lower - p.y));
          float lashLine = inside(abs(p.y - upper) - 0.10 * (1.0 - smoothstep(0.55, 1.02, abs(p.x)))) * smoothstep(0.02, 0.2, shut);
          c = mix(c, uLid, eyeLid);
          c = mix(c, uLash, lashLine * step(abs(p.x), 0.96));
          // Fully shut, the skin below the dome takes over from the lid: no disc shows around the lash.
          if (uClosed > 0.97 && lashLine < 0.5) discard;
          eyeLid = max(eyeLid, lashLine);
          eyeShine *= 1.0 - eyeLid;
          eyeLight *= 1.0 - eyeLid;
          diffuseColor.rgb = c;
        }`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.78, eyeLid);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * eyeLight + vec3(0.55) * eyeShine;");
      extend?.(shader);
    },
  });
  material.vertexColors = false;
  return { material, state };
}
