import type { MeshLambertMaterial, MeshStandardMaterial } from "three";
import { clayMaterial, type FadeMode } from "./clay.ts";

/**
 * A thin wet shell over a round body: clear in the middle, bright along the
 * outline, with a window-shaped highlight that always sits upper left on
 * screen, as on the drawn bubbles.
 */
export function glassMaterial(o: { key: string; fade?: FadeMode }): MeshStandardMaterial | MeshLambertMaterial {
  const material = clayMaterial({
    key: `glass:${o.key}`, fade: o.fade, roughness: 0.12,
    extend: (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
        vec3 toEye = normalize(vViewPosition);
        float facing = saturate(dot(normal, toEye));
        // Coordinates over the visible half of the ball, turned so that the spots lie along its rim.
        vec2 spot = mat2(0.788, -0.616, 0.616, 0.788) * normal.xy;
        float soft = fwidth(spot.x) * 1.2 + 0.012;
        float big = 1.0 - smoothstep(1.0 - soft * 6.0, 1.0 + soft * 6.0, length((spot - vec2(0.03, 0.66)) / vec2(0.185, 0.105)));
        float small = 1.0 - smoothstep(0.05 - soft, 0.05 + soft, length(spot - vec2(0.31, 0.62)));
        small = max(small, 1.0 - smoothstep(0.042 - soft, 0.042 + soft, length(spot - vec2(-0.27, 0.61))));
        float shine = max(big, small);
        float ring = smoothstep(0.62, 0.05, facing);
        float low = smoothstep(0.25, -0.75, normal.y);
        vec3 lit = outgoingLight;
        diffuseColor.a = max(ring * (0.55 - 0.4 * low), shine * 0.94);
        outgoingLight = mix(lit, vec3(1.0) * (0.25 + 1.4 * min(1.0, uRimStrength * 1.6)), shine * 0.85);
        #include <opaque_fragment>`);
    },
  });
  material.transparent = true;
  material.depthWrite = false;
  return material;
}
