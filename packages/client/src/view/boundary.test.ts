import { readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIBRARY = /^(pixi\.js|three|@pixi\/|pixi\.js\/|three\/)/;

/** The files of game/ that draw the 2D world; everything else there and in ui/ is the client's rules (docs/design/3d.md, section 5.1). */
const DRAWING_2D = [
  "view2d", "stage", "ground", "water", "scenery", "lighting", "weather", "entities", "effects", "skillfx", "aimMarker", "palSprites",
].map((name) => `${name}.ts`);

/** Until the explorers are 3D (D4), the wardrobe and the lobby draw them with the doll of the 2D client. */
const ALLOWED = new Set(["ui/wardrobe.ts ../game/art/doll.ts"]);

const sources = (folder: string) =>
  readdirSync(join(SRC, folder)).filter((f) => /\.ts$/.test(f) && !/\.test\.ts$/.test(f)).map((f) => `${folder}/${f}`);

/** Every module a file imports: `import`/`export ... from "x"`, `import "x"`, `import("x")`, types too. */
function importsOf(text: string): string[] {
  return [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)].map((m) => m[1]);
}

describe("importsOf", () => {
  it("finds every way of importing", () => {
    const text = 'import a from "a";\nimport type { B } from "b";\nimport {\n  c,\n} from "c";\nimport "d";\nconst e = import("e");\nexport * from "f";';
    expect(importsOf(text)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});

describe("the view boundary", () => {
  it("view/types.ts knows no drawing library and no code of the client", () => {
    expect(importsOf(readFileSync(join(SRC, "view/types.ts"), "utf8"))).toEqual(["@petgame/shared"]);
  });

  it("the rules of game/ and ui/ import neither a drawing library nor the 2D drawing", () => {
    const files = [...sources("game").filter((f) => !DRAWING_2D.includes(basename(f))), ...sources("ui")];
    expect(files).toContain("game/Game.ts");
    const found = files.flatMap((file) =>
      importsOf(readFileSync(join(SRC, file), "utf8"))
        .filter((to) => LIBRARY.test(to) || DRAWING_2D.includes(basename(to)) || /(^|\/)(art|world3d)\//.test(to))
        .map((to) => `${file} ${to}`),
    );
    expect(found.filter((line) => !ALLOWED.has(line)), "go through game.view (view/types.ts)").toEqual([]);
  });

  it("the 2D drawing files are all there (take a deleted one off the list)", () => {
    expect(DRAWING_2D.filter((f) => !sources("game").includes(`game/${f}`))).toEqual([]);
  });
});
