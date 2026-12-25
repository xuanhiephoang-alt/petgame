import { existsSync, readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { MeshLambertMaterial, MeshStandardMaterial, ShaderLib, UniformsUtils, type Material, type WebGLProgramParametersWithUniforms } from "three";
import { clayMaterial, DEFAULT_EYE, eyeMaterial, glassMaterial, glowMaterial, look, setFade, setShading } from "./index.ts";

/** Runs a material's shader changes on Three.js's own source, as the renderer would. */
function compile(material: Material): WebGLProgramParametersWithUniforms {
  const kind = material instanceof MeshStandardMaterial ? "standard" : material instanceof MeshLambertMaterial ? "lambert" : "basic";
  const source = ShaderLib[kind];
  const shader = { uniforms: UniformsUtils.clone(source.uniforms), vertexShader: source.vertexShader, fragmentShader: source.fragmentShader } as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, undefined as never);
  return shader;
}

afterEach(() => setShading("standard"));

describe("materials", () => {
  it("follow the shading level, and keep the two apart in the program cache", () => {
    const fine = clayMaterial({ key: "a" });
    setShading("lambert");
    const plain = clayMaterial({ key: "a" });
    expect(fine).toBeInstanceOf(MeshStandardMaterial);
    expect(plain).toBeInstanceOf(MeshLambertMaterial);
    expect(fine.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
    expect(clayMaterial({ key: "a" }).customProgramCacheKey()).toBe(plain.customProgramCacheKey());
  });

  it("share the world's uniforms instead of copying them", () => {
    expect(compile(clayMaterial({ key: "a" })).uniforms.uRimColor).toBe(look.rimColor);
  });

  it("find every place in Three.js's shaders they need", () => {
    for (const mode of ["standard", "lambert"] as const) {
      setShading(mode);
      expect(compile(clayMaterial({ key: "a", fade: "uniform" })).fragmentShader).toMatch(/uFade <[\s\S]*rimEdge/);
      const eye = compile(eyeMaterial(DEFAULT_EYE, "uniform").material);
      expect(eye.vertexShader).toContain("vEye = uv");
      expect(eye.fragmentShader).toMatch(/uFade <[\s\S]*eyeShine;[\s\S]*rimEdge/);
      expect(compile(glassMaterial({ key: "a" })).fragmentShader).toContain("float shine = max(big, small)");
    }
    expect(compile(glowMaterial({ key: "a", fade: "uniform" })).fragmentShader).toContain("uFade <");
  });

  it("fade each on their own, or per instance", () => {
    const a = clayMaterial({ key: "a", fade: "uniform" }), b = clayMaterial({ key: "a", fade: "uniform" });
    setFade(a, 0.3);
    expect(compile(a).uniforms.uFade!.value).toBe(0.3);
    expect(compile(b).uniforms.uFade!.value).toBe(1);
    expect(compile(clayMaterial({ key: "a", fade: "instance" })).vertexShader).toContain("attribute float aFade");
    // Nothing to fade: ignored.
    setFade(clayMaterial({ key: "a" }), 0.5);
  });
});

describe("our shaders", () => {
  it("never call smoothstep with the higher edge first: GLSL ES leaves the result open", () => {
    const wrong: string[] = [];
    let seen = 0;
    // The people come with a later task; from then on they are checked too.
    const folders = ["./", "../pals/", "../people/"].filter((f) => existsSync(new URL(f, import.meta.url)));
    for (const folder of folders) for (const file of readdirSync(new URL(folder, import.meta.url)).filter((f) => /(?<!\.test)\.ts$/.test(f))) {
      for (const m of readFileSync(new URL(folder + file, import.meta.url), "utf8").matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) {
        seen++;
        if (Number(m[1]) >= Number(m[2])) wrong.push(`${file}: ${m[0]}`);
      }
    }
    expect(seen).toBeGreaterThan(10);
    expect(wrong).toEqual([]);
  });
});
