import { fileURLToPath } from "node:url";

/** The e2e server (playwright.config.ts): it builds the client first and serves dist/, like `npm run play`. Same as baseURL. */
export const SERVER = "http://localhost:2567";

/** The lobby script of the build: the entry chunk /build/index-<hash>.js (index.html's module tag; Vite assetsDir "build"). */
export const LOBBY_SCRIPT = /\/build\/index-[\w-]+\.js(\?.*)?$/;

/** How long index.html's load watchdog waits before it says the lobby is still loading (docs/design/multiplayer.md). */
export const LOBBY_SLOW_MS = 15_000;

/** dist/build of the client the e2e server serves (filled by `npm run build` before the server starts). */
export const BUILD_DIR = fileURLToPath(new URL("../../packages/client/dist/build/", import.meta.url));

/**
 * The scripts a built index.html loads: `modules` = src of every <script type="module">, `preloads` = href of every
 * <link rel="modulepreload">, as written. Comments are dropped first (index.html's comments mention <script>).
 */
export function lobbyTags(html: string): { modules: string[]; preloads: string[] } {
  const modules: string[] = [];
  const preloads: string[] = [];
  // Attributes are read by name, so their order in the tag does not matter.
  const attr = (tag: string, name: string): string | undefined => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
  for (const tag of html.replace(/<!--[\s\S]*?-->/g, "").match(/<(?:script|link)\b[^>]*>/g) ?? []) {
    if (tag.startsWith("<script") && attr(tag, "type") === "module") {
      const src = attr(tag, "src");
      if (src !== undefined) modules.push(src);
    } else if (tag.startsWith("<link") && attr(tag, "rel") === "modulepreload") {
      const href = attr(tag, "href");
      if (href !== undefined) preloads.push(href);
    }
  }
  return { modules, preloads };
}
