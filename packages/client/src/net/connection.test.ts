import { afterEach, describe, expect, it, vi } from "vitest";
import { MatchMakeError } from "@colyseus/sdk";
import { WORLD_LIMIT_ERROR } from "@petgame/shared";
import { inviteLink, joinFailure, lobbyUrl, serverUrl } from "./connection.ts";

/** Pretends the page is open at `href`: lobbyUrl reads the global `location`, which Node does not have (a URL has the same parts). */
function pageAt(href: string) {
  vi.stubGlobal("location", new URL(href));
}

describe("lobbyUrl", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("puts the world in the address when it is kept, keeping the other settings", () => {
    pageAt("http://localhost:5173/?quality=low");
    const url = new URL(lobbyUrl("abc123", true));
    expect(url.origin + url.pathname).toBe("http://localhost:5173/");
    expect(url.searchParams.get("room")).toBe("abc123");
    expect(url.searchParams.get("quality")).toBe("low");
  });

  it("puts the world in the address once, even when the page was opened from an invite to it", () => {
    pageAt("http://192.168.1.20:2567/?room=abc123&quality=low");
    const url = new URL(lobbyUrl("abc123", true));
    expect(url.searchParams.getAll("room")).toEqual(["abc123"]);
    expect(url.searchParams.get("quality")).toBe("low");
  });

  it("drops the world from the address when it is not kept (closed, or the server restarted): a new one opens on the same map", () => {
    pageAt("http://localhost:5173/?room=abc123&quality=low");
    const url = new URL(lobbyUrl("abc123", false));
    expect(url.searchParams.has("room")).toBe(false);
    expect(url.searchParams.get("quality")).toBe("low");
    expect(url.origin + url.pathname).toBe("http://localhost:5173/");
  });

  it("keeps the #fragment of the address", () => {
    pageAt("http://localhost:5173/?quality=low#top");
    expect(new URL(lobbyUrl("abc123", true)).hash).toBe("#top");
    expect(new URL(lobbyUrl("abc123", false)).hash).toBe("#top");
  });

  it("leaves an address without a world as it is when the world is not kept", () => {
    pageAt("https://petgame.example/");
    expect(lobbyUrl("abc123", false)).toBe("https://petgame.example/");
  });
});

describe("joinFailure", () => {
  it("tells a closed world from a full one by the lock", () => {
    expect(joinFailure(new MatchMakeError('room "abc" not found', 522))).toBe("closed");
    expect(joinFailure(new MatchMakeError('room "abc" is locked', 522))).toBe("full");
    expect(joinFailure({ code: 522, message: 'room "abc" is locked' })).toBe("full");
  });

  it("calls a server that cannot be reached unreachable", () => {
    expect(joinFailure({ code: undefined, message: "Failed to fetch" })).toBe("unreachable");
    expect(joinFailure({ code: "ECONNREFUSED", message: "fetch failed" })).toBe("unreachable");
    expect(joinFailure(new MatchMakeError("shutting down", 503))).toBe("unreachable");
    expect(joinFailure(new Error("x"))).toBe("unreachable");
  });

  it("tells the server's world cap from the address cap", () => {
    expect(joinFailure(new MatchMakeError(WORLD_LIMIT_ERROR.address, 429))).toBe("tooMany");
    expect(joinFailure(new MatchMakeError(WORLD_LIMIT_ERROR.server, 429))).toBe("busy");
    // A proxy rate limit has other words: still a "try again later".
    expect(joinFailure({ code: 429, message: "Too Many Requests" })).toBe("busy");
  });

  it("calls everything else failed", () => {
    expect(joinFailure(new MatchMakeError("no", 525))).toBe("failed");
    expect(joinFailure({ code: 4002 })).toBe("failed");
    expect(joinFailure("boom")).toBe("failed");
    expect(joinFailure(null)).toBe("failed");
  });
});

describe("inviteLink", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is the address of the world, the same as lobbyUrl with the world kept", () => {
    pageAt("http://h/?quality=low&room=old");
    expect(inviteLink("abc")).toBe(lobbyUrl("abc", true));
  });

  it("sets the room and keeps the other parameters", () => {
    pageAt("http://h/?quality=low&room=old");
    const url = new URL(inviteLink("abc"));
    expect(url.searchParams.get("room")).toBe("abc");
    expect(url.searchParams.get("quality")).toBe("low");
  });
});

describe("serverUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is VITE_SERVER_URL when it is set, whatever the page and the build", () => {
    vi.stubEnv("VITE_SERVER_URL", "https://game.example:8443");
    vi.stubEnv("PROD", true);
    pageAt("http://localhost:2567/");
    expect(serverUrl()).toBe("https://game.example:8443");
  });

  it("is the page's own origin on a build", () => {
    vi.stubEnv("VITE_SERVER_URL", "");
    vi.stubEnv("PROD", true);
    pageAt("https://petgame.example/?room=abc");
    expect(serverUrl()).toBe("https://petgame.example");
    pageAt("http://192.168.1.20:2567/");
    expect(serverUrl()).toBe("http://192.168.1.20:2567");
  });

  it("is port 2567 of the page's host on Vite dev over http", () => {
    vi.stubEnv("VITE_SERVER_URL", "");
    vi.stubEnv("PROD", false);
    pageAt("http://192.168.1.20:5173/?quality=low");
    expect(serverUrl()).toBe("http://192.168.1.20:2567");
  });

  it("is port 2567 of the page's host on Vite dev over https, with https", () => {
    vi.stubEnv("VITE_SERVER_URL", "");
    vi.stubEnv("PROD", false);
    pageAt("https://dev.local:5173/");
    expect(serverUrl()).toBe("https://dev.local:2567");
  });
});
