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
        small = max(small, 1.0 - smoothstep(0.03 - soft, 0.03 + soft, length(spot - vec2(0.44, 0.53))));
        float shine = max(big, small);
        float ring = 1.0 - smoothstep(0.05, 0.62, facing);
        float low = 1.0 - smoothstep(-0.75, 0.25, normal.y);
        // The warm light along the edge of clay would turn yellow-green on blue water: only its brightness is kept.
        vec3 lit = mix(outgoingLight, dot(outgoingLight, vec3(0.3, 0.5, 0.2)) * vec3(0.92, 1.17, 1.33), ring);
        diffuseColor.a = max(ring * (0.55 - 0.4 * low), shine * 0.94);
        outgoingLight = mix(lit, vec3(1.0) * (0.25 + 1.4 * min(1.0, uRimStrength * 1.6)), shine * 0.85);
        #include <opaque_fragment>`);
    },
  });
  material.transparent = true;
  material.depthWrite = false;
  return material;
}
