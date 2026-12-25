import {
  DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearMipmapNearestFilter, RGBAFormat, RedFormat, RepeatWrapping, SRGBColorSpace, UnsignedByteType, Vector4, type Material,
} from "three";
import { BORDER } from "@petgame/shared";
import { toUnits } from "./coords.ts";
import type { GroundMap } from "./groundMap.ts";
import { COLS, ROWS, STEP, type HeightField } from "./heightfield.ts";
import { NOISE_SIZE, buildNoiseTile } from "./noiseTile.ts";

/** Uniforms every shader that lies on the ground shares. */
export type GroundUniforms = ReturnType<typeof groundUniforms>;

/** GLSL: declares those uniforms, the map position of a world point, and the height of the ground there. */
export const GROUND_GLSL = /* glsl */ `
uniform highp sampler2D uHeight;
uniform sampler2D uGround;
uniform sampler2D uBare;
uniform sampler2D uKinds;
uniform sampler2D uWater;
uniform sampler2D uNoise;
uniform sampler2D uBumps;
uniform vec4 uMap;
vec2 mapUv(vec2 p) { return (p + uMap.xy) * uMap.zw; }
float groundHeight(vec2 p) { return texture2D(uHeight, mapUv(p)).r; }
`;

/** Puts the baked ground on the GPU. The height texture holds the very samples `HeightField.at` reads. */
export function groundUniforms(field: HeightField, map: GroundMap) {
  const half = new Uint16Array(field.height.length);
  for (let i = 0; i < half.length; i++) half[i] = DataUtils.toHalfFloat(field.height[i]);
  const height = new DataTexture(half, COLS, ROWS, RedFormat, HalfFloatType);
  height.minFilter = height.magFilter = LinearFilter;
  height.needsUpdate = true;
  const noise = buildNoiseTile(), border = toUnits(BORDER);
  const color = texture(map.color, COLS, ROWS);
  const bare = texture(map.bare, COLS, ROWS);
  color.colorSpace = bare.colorSpace = SRGBColorSpace;
  return {
    uHeight: { value: height },
    uGround: { value: color },
    uBare: { value: bare },
    uKinds: { value: texture(map.kinds, COLS, ROWS) },
    uWater: { value: texture(map.water, COLS, ROWS) },
    uNoise: { value: tiled(noise.tile) },
    uBumps: { value: tiled(noise.bumps) },
    uMap: { value: new Vector4(border, border, 1 / (COLS * STEP), 1 / (ROWS * STEP)) },
  };
}

/** Switches a painted shader to its cheap version (`#ifdef PLAIN`) and back. */
export function setPlain(material: Material, on: boolean): void {
  material.defines = on ? { PLAIN: "" } : {};
  material.needsUpdate = true;
}

/** Cheaper sampling of the noise for the plain shaders. */
export function setNoiseFilter(uniforms: GroundUniforms, plain: boolean, anisotropy: number): void {
  for (const { value } of [uniforms.uNoise, uniforms.uBumps]) {
    value.minFilter = plain ? LinearMipmapNearestFilter : LinearMipmapLinearFilter;
    value.anisotropy = plain ? 1 : anisotropy;
    value.needsUpdate = true;
  }
}

export function disposeGround(uniforms: GroundUniforms): void {
  for (const { value } of Object.values(uniforms)) if (value instanceof DataTexture) value.dispose();
}

function texture(data: Uint8Array, width: number, height: number): DataTexture {
  const out = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  out.minFilter = out.magFilter = LinearFilter;
  out.needsUpdate = true;
  return out;
}

function tiled(data: Uint8Array): DataTexture {
  const out = texture(data, NOISE_SIZE, NOISE_SIZE);
  out.wrapS = out.wrapT = RepeatWrapping;
  out.minFilter = LinearMipmapLinearFilter;
  out.generateMipmaps = true;
  return out;
}
