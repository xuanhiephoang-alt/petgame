/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";

/**
 * The source of every module next to this file, by name (`./alphas.ts`). Read through Vite (`?raw`), not `node:fs`: the
 * node types would join this package's own type check and stop it from refusing a `node:` import in shared code, which
 * runs in the browser too.
 */
const SOURCES = import.meta.glob<string>("./*.ts", { query: "?raw", import: "default", eager: true });

/**
 * Value imports and re-exports between the modules next to this file: `from` -> the files it loads. Type-only ones are
 * left out (erased at run time): `import type`, or a `{ }` whose names all start with `type `.
 */
function valueImports(): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  for (const [path, source] of Object.entries(SOURCES)) {
    const file = path.slice(2);
    if (file.endsWith(".test.ts")) continue;
    const edges: string[] = [];
    for (const m of source.matchAll(/^(import|export)\s+(type\s+)?[^;]*?from\s+"\.\/([^"]+)"/gms)) {
      const names = /\{([^}]*)\}/.exec(m[0])?.[1];
      const typeOnly = !!m[2] || (names !== undefined && names.split(",").every((n) => !n.trim() || n.trim().startsWith("type ")));
      if (!typeOnly) edges.push(m[3]);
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
    const graph = valueImports();
    expect(graph.size, "the modules were found").toBeGreaterThan(20);
    expect(findCycles(graph)).toEqual([]);
  });
});
