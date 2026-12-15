import { describe, expect, it } from "vitest";

/** The one Vite `import.meta` call this file makes, typed here only (T96b). */
interface ViteGlob {
  glob(pattern: string, options: { query: "?raw"; import: "default"; eager: true }): Record<string, string>;
}

/**
 * The source of every module next to this file, by name (`./alphas.ts`). Read through Vite (`?raw`), not `node:fs`: the
 * node types would join this package's own type check and stop it from refusing a `node:` import in shared code, which
 * runs in the browser too. `import.meta` is cast here, with no `vite/client` reference: that would make Vite's
 * `import.meta.env`/`glob`/`hot` types global to the whole of shared's type check (T96b). Vite still rewrites the call
 * (the cast is gone by then).
 */
const SOURCES = (import.meta as unknown as ViteGlob).glob("./*.ts", { query: "?raw", import: "default", eager: true });

// Shared's type check must not know Vite's `import.meta` (T96b): if a `vite/client` reference comes back anywhere in
// shared, this line stops erroring and `tsc -p packages/shared` fails on the unused directive.
// @ts-expect-error -- `env` is Vite's, unknown to shared on purpose
void import.meta.env;

/**
 * Value imports and re-exports between modules, from their sources keyed "./name.ts": `name.ts` -> the files it loads, in
 * source order. Test files are left out. Counted: `import … from`, `export … from` and a bare `import "./x.ts"` (it runs
 * x.ts). Left out, being erased at run time: `import type`/`export type`, and a clause that is only `{ … }` with every
 * name marked `type` (with no default name or `* as` before it; this holds because the base tsconfig has no
 * `verbatimModuleSyntax`, which would keep `import { type X }` as a bare import). A dynamic `import()` is left out too:
 * it runs after load, so it makes no load-order (TDZ) trouble.
 */
function importGraph(sources: Record<string, string>): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  for (const [path, source] of Object.entries(sources)) {
    const file = path.slice(2);
    if (file.endsWith(".test.ts")) continue;
    const edges: string[] = [];
    // The clause before `from` is absent for a bare `import "./x.ts"`; it cannot run over a string (`[^;"]`).
    for (const m of source.matchAll(/^(import|export)\s+(type\s+)?(?:([^;"]*?)\s*from\s+)?"\.\/([^"]+)"/gms)) {
      const clause = m[3]?.trim();
      const typeOnly = !!m[2] || (clause !== undefined && /^\{[^}]*\}$/.test(clause) && clause.slice(1, -1).split(",").every((n) => !n.trim() || n.trim().startsWith("type ")));
      if (!typeOnly) edges.push(m[4]);
    }
    graph.set(file, edges);
  }
  return graph;
}

/** Every cycle the graph has, one path each, as "a.ts → b.ts → a.ts" (depth-first: white, grey, black). */
function findCycles(graph: Map<string, string[]>): string[] {
  const state = new Map<string, "grey" | "black">();
  const path: string[] = [];
  const cycles: string[] = [];
  const visit = (node: string) => {
    state.set(node, "grey");
    path.push(node);
    for (const next of graph.get(node) ?? []) {
      if (!graph.has(next)) continue;
      if (state.get(next) === "grey") cycles.push([...path.slice(path.indexOf(next)), next].join(" → "));
      else if (!state.has(next)) visit(next);
    }
    path.pop();
    state.set(node, "black");
  };
  for (const node of graph.keys()) if (!state.has(node)) visit(node);
  return cycles;
}

describe("imports", () => {
  /**
   * A cycle loads fine until one side uses the other's value at module level (a TDZ error at load). T35 made one between
   * combat.ts and alphas.ts; T96 removed it. Type-only imports are erased, so they are left out.
   */
  it("has no import cycle between its modules (type-only imports aside)", () => {
    const graph = importGraph(SOURCES);
    expect(graph.size, "the modules were found").toBeGreaterThan(20);
    expect(findCycles(graph)).toEqual([]);
  });

  it("reads every form of import and export (fake sources)", () => {
    const src = [
      'import "./side.ts";',
      'import Def, { type X } from "./def.ts";',
      'import { type Y } from "./typeOnly.ts";',
      'import type { Z } from "./typeKw.ts";',
      'import { a, type B } from "./mixed.ts";',
      'import * as ns from "./ns.ts";',
      'export * from "./star.ts";',
      'export type { W } from "./reType.ts";',
      "import {\n  c,\n  d,\n} from \"./multi.ts\";",
      'const path = "./notImport.ts";',
      'const later = () => import("./dynamic.ts");',
    ].join("\n");
    expect(importGraph({ "./a.ts": src }).get("a.ts")).toEqual(["side.ts", "def.ts", "mixed.ts", "ns.ts", "star.ts", "multi.ts"]);
  });

  it("finds a cycle made by a bare import, and none made by type-only imports (fake sources)", () => {
    expect(findCycles(importGraph({ "./a.ts": 'import { b } from "./b.ts";', "./b.ts": 'import "./a.ts";' }))).toEqual(["a.ts → b.ts → a.ts"]);
    expect(findCycles(importGraph({ "./a.ts": 'import { type B } from "./b.ts";', "./b.ts": 'import type { A } from "./a.ts";' }))).toEqual([]);
  });

  it("leaves test files out", () => {
    expect([...importGraph({ "./a.ts": "", "./a.test.ts": 'import "./a.ts";' }).keys()]).toEqual(["a.ts"]);
  });
});
