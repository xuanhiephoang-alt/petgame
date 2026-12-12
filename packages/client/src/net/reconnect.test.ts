import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CloseCode } from "@colyseus/sdk";
import { CLOSE_REPLACED, RECONNECT_TRY_MS } from "@petgame/shared";
import {
  AUTO_REJOIN_GAP_MS, ConnectionWatch, HUNG_TRY_MS, PING_EVERY_MS, RESUME_RETRY_MS, STALL_MS, isTryHung, lostReason, mayRejoinAgain, reloadWhenRestored, retakePlace,
  type NetStatus, type RetakeDeps, type WatchedRoom,
} from "./reconnect.ts";

/** The code the SDK takes as "may try to reconnect": closing with it reports the drop at once, as the real transport does. */
const MAY_TRY_RECONNECT = CloseCode.MAY_TRY_RECONNECT;

/** A stand-in for the SDK's Room: its signals are lists of callbacks, and what the watch asks of it is recorded. */
function fakeRoom() {
  const handlers = {
    drop: [] as ((code: number) => void)[],
    reconnect: [] as (() => void)[],
    leave: [] as ((code: number) => void)[],
    state: [] as (() => void)[],
  };
  const unanswered: (() => void)[] = [];
  // What the SDK keeps: the count of reconnection tries and the socket of the current one (readyState: 0 connecting, 1 open, 2 closing, 3 closed).
  const sdk = { retryCount: 0, readyState: 3 };
  const calls = { pings: 0, leave: [] as (boolean | undefined)[], close: [] as (number | undefined)[] };
  const room: WatchedRoom = {
    onDrop: (callback) => handlers.drop.push(callback),
    onReconnect: (callback) => handlers.reconnect.push(callback),
    onLeave: (callback) => handlers.leave.push(callback),
    onStateChange: (callback) => handlers.state.push(callback),
    ping: (callback) => {
      calls.pings++;
      unanswered.push(() => callback(1));
    },
    leave: (consented) => calls.leave.push(consented),
    connection: {
      get transport() {
        return { ws: { readyState: sdk.readyState } };
      },
      close: (code) => {
        calls.close.push(code);
        if (code === MAY_TRY_RECONNECT) handlers.drop.forEach((h) => h(code));
      },
    },
    reconnection: {
      get retryCount() {
        return sdk.retryCount;
      },
      enabled: true, maxRetries: 15, maxDelay: 5000, minUptime: 5000, maxEnqueuedMessages: 10 },
  };
  return {
    room,
    calls,
    sdk,
    /** The server answers every ping sent so far. */
    answer: () => unanswered.splice(0).forEach((reply) => reply()),
    /** What the SDK does to the room's signals. */
    fire: {
      drop: (code = 1006) => handlers.drop.forEach((h) => h(code)),
      reconnect: () => handlers.reconnect.forEach((h) => h()),
      leave: (code: number) => handlers.leave.forEach((h) => h(code)),
      state: () => handlers.state.forEach((h) => h()),
    },
  };
}

describe("ConnectionWatch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("applies the reconnect policy to the SDK", () => {
    const { room } = fakeRoom();
    new ConnectionWatch(room);
    expect(room.reconnection).toMatchObject({ enabled: true, minUptime: 0, maxDelay: 2000, maxRetries: 30, maxEnqueuedMessages: 0 });
  });

  it("goes reconnecting on a drop, once, and back online on reconnect", () => {
    const { room, fire } = fakeRoom();
    const watch = new ConnectionWatch(room);
    const seen: [NetStatus, NetStatus][] = [];
    watch.onChange((status, previous) => seen.push([status, previous]));
    expect(watch.online).toBe(true);

    fire.drop(1006);
    fire.drop(1006); // every try that fails drops again
    expect(seen).toEqual([[{ state: "reconnecting" }, { state: "online" }]]);
    expect(watch.online).toBe(false);

    fire.reconnect();
    expect(seen).toHaveLength(2);
    expect(seen[1]).toEqual([{ state: "online" }, { state: "reconnecting" }]);
    expect(watch.online).toBe(true);
  });

  it("gives up after RECONNECT_TRY_MS and leaves if a late try still gets in", () => {
    const { room, calls, fire } = fakeRoom();
    const watch = new ConnectionWatch(room);
    fire.drop(1006);
    vi.advanceTimersByTime(RECONNECT_TRY_MS - 1);
    expect(watch.status).toEqual({ state: "reconnecting" });
    vi.advanceTimersByTime(1);
    expect(watch.status).toEqual({ state: "lost", reason: "failed" });
    expect(room.reconnection.enabled).toBe(false);
    expect(room.reconnection.maxRetries).toBe(0);

    expect(vi.getTimerCount()).toBe(0); // nothing is timed any more
    // A try already under way gets in after all: the place goes straight back to the server.
    expect(calls.leave).toEqual([]);
    fire.reconnect();
    expect(calls.leave).toEqual([true]);
    expect(watch.status).toEqual({ state: "lost", reason: "failed" });
  });

  it("does not give up once back online", () => {
    const { room, fire } = fakeRoom();
    const watch = new ConnectionWatch(room);
    fire.drop(1006);
    vi.advanceTimersByTime(RECONNECT_TRY_MS - 1000);
    fire.reconnect();
    // Past the time the give-up was set for, with the state coming in as it does.
    for (let t = 0; t < RECONNECT_TRY_MS; t += 1000) {
      vi.advanceTimersByTime(1000);
      fire.state();
    }
    expect(watch.status).toEqual({ state: "online" });
    expect(room.reconnection.enabled).toBe(true);
  });

  it("names why the world was lost from the close code", () => {
    expect([CLOSE_REPLACED, 4001, 4000, 4003, 1006].map((code) => lostReason(code))).toEqual(["replaced", "shutdown", "left", "failed", "failed"]);
    expect([CLOSE_REPLACED, 4001, 4000, 4003, 1006].map((code) => lostReason(code, true))).toEqual(["replaced", "shutdown", "left", "refused", "failed"]);

    const { room, fire } = fakeRoom();
    const watch = new ConnectionWatch(room);
    fire.leave(CLOSE_REPLACED);
    expect(watch.status).toEqual({ state: "lost", reason: "replaced" });
    fire.leave(4003); // the first reason stays
    expect(watch.status).toEqual({ state: "lost", reason: "replaced" });
  });

  it("pings while online and treats a silent connection as dropped", () => {
    const { room, calls } = fakeRoom();
    const watch = new ConnectionWatch(room);
    vi.advanceTimersByTime(STALL_MS);
    expect(calls.pings).toBe(STALL_MS / PING_EVERY_MS); // one every PING_EVERY_MS
    expect(calls.close).toEqual([]);
    expect(watch.online).toBe(true);

    // Nothing came back for longer than STALL_MS: closed once, as the SDK's "may try to reconnect", which it takes as a drop.
    vi.advanceTimersByTime(PING_EVERY_MS);
    expect(calls.close).toEqual([MAY_TRY_RECONNECT]);
    expect(watch.status).toEqual({ state: "reconnecting" });
    vi.advanceTimersByTime(10_000);
    expect(calls.close).toEqual([MAY_TRY_RECONNECT]);
    expect(calls.pings).toBe(STALL_MS / PING_EVERY_MS); // not pinging while reconnecting
  });

  it("leaves an answering connection alone", () => {
    // Every ping is answered.
    const answering = fakeRoom();
    const watch = new ConnectionWatch(answering.room);
    for (let t = 0; t < 30_000; t += PING_EVERY_MS) {
      vi.advanceTimersByTime(PING_EVERY_MS);
      answering.answer();
    }
    expect(answering.calls.close).toEqual([]);
    expect(watch.online).toBe(true);

    // No ping is answered, but the state keeps coming.
    const patching = fakeRoom();
    const other = new ConnectionWatch(patching.room);
    for (let t = 0; t < 30_000; t += 1000) {
      vi.advanceTimersByTime(1000);
      patching.fire.state();
    }
    expect(patching.calls.close).toEqual([]);
    expect(other.online).toBe(true);
  });

  it("gives the connection a moment after the page slept", () => {
    const { room, calls } = fakeRoom();
    const watch = new ConnectionWatch(room);
    // A phone with its screen off: the clock moves on, no timer runs. The next beat does not blame the silence.
    vi.setSystemTime(Date.now() + 60_000);
    vi.advanceTimersByTime(PING_EVERY_MS);
    expect(calls.close).toEqual([]);
    expect(calls.pings).toBe(1);
    expect(watch.online).toBe(true);

    // It then gets the usual STALL_MS to answer.
    vi.advanceTimersByTime(STALL_MS);
    expect(calls.close).toEqual([]);
    vi.advanceTimersByTime(PING_EVERY_MS);
    expect(calls.close).toEqual([MAY_TRY_RECONNECT]);
    expect(watch.status).toEqual({ state: "reconnecting" });
  });

  it("leaving on purpose", () => {
    // Online: the server is told, the place is freed, nothing is watched any more.
    const online = fakeRoom();
    const watch = new ConnectionWatch(online.room);
    watch.leave();
    expect(online.calls.leave).toEqual([true]);
    expect(watch.status).toEqual({ state: "lost", reason: "left" });
    expect(online.room.reconnection.enabled).toBe(false);
    const pings = online.calls.pings;
    vi.advanceTimersByTime(20_000);
    expect(online.calls.pings).toBe(pings);
    watch.leave(); // closing twice (pagehide again) does nothing more
    expect(online.calls.leave).toEqual([true]);

    // Reconnecting: there is no connection to say goodbye on, only the retries to stop.
    const dropped = fakeRoom();
    const other = new ConnectionWatch(dropped.room);
    dropped.fire.drop(1006);
    other.leave();
    expect(vi.getTimerCount()).toBe(0); // the wait to give up is stopped too
    expect(dropped.calls.leave).toEqual([]);
    expect(dropped.room.reconnection.enabled).toBe(false);
    expect(other.status).toEqual({ state: "lost", reason: "left" });
  });

  it("stops watching once lost", () => {
    const { room, calls, fire } = fakeRoom();
    new ConnectionWatch(room);
    fire.leave(4003);
    expect(vi.getTimerCount()).toBe(0); // the beat is stopped, not just ignored
    vi.advanceTimersByTime(20_000);
    expect(calls.pings).toBe(0);
    expect(calls.close).toEqual([]);
  });

  it("lets a listener that throws spoil neither the others nor the SDK", () => {
    const { room, fire } = fakeRoom();
    const watch = new ConnectionWatch(room);
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const heard: string[] = [];
    watch.onChange(() => {
      throw new Error("a broken listener");
    });
    watch.onChange((status) => heard.push(status.state));
    expect(() => fire.drop(1006)).not.toThrow(); // runs inside the SDK's close handling, before its retry starts
    expect(heard).toEqual(["reconnecting"]);
    expect(quiet).toHaveBeenCalledOnce();
    quiet.mockRestore();
  });

  describe("a reconnection try that hangs (T24)", () => {
    it("is closed once, after HUNG_TRY_MS, when its socket is open and the count has not moved", () => {
      const { room, calls, sdk, fire } = fakeRoom();
      new ConnectionWatch(room);
      sdk.retryCount = 1;
      sdk.readyState = 0;
      fire.drop(1006);
      vi.advanceTimersByTime(HUNG_TRY_MS - PING_EVERY_MS);
      expect(calls.close).toEqual([]);
      vi.advanceTimersByTime(PING_EVERY_MS * 2);
      expect(calls.close).toEqual([CloseCode.MAY_TRY_RECONNECT]);
      vi.advanceTimersByTime(PING_EVERY_MS * 2); // the clock restarted: not again at once
      expect(calls.close).toHaveLength(1);
      // The SDK started try 2; it hangs too, and is closed 8 s later, not before.
      sdk.retryCount = 2;
      vi.advanceTimersByTime(6000);
      expect(calls.close).toHaveLength(1);
      vi.advanceTimersByTime(4000);
      expect(calls.close).toHaveLength(2);
    });

    it("is never closed while the SDK waits between two tries (the old socket is closing or closed)", () => {
      const { room, calls, sdk, fire } = fakeRoom();
      new ConnectionWatch(room);
      sdk.retryCount = 1;
      for (const state of [2, 3]) {
        sdk.readyState = state;
        fire.drop(1006);
        vi.advanceTimersByTime(25_000);
        expect(calls.close).toEqual([]);
      }
    });

    it("is left alone while tries keep failing and counting", () => {
      const { room, calls, sdk, fire } = fakeRoom();
      new ConnectionWatch(room);
      fire.drop(1006);
      sdk.readyState = 1;
      for (let t = 0; t < RECONNECT_TRY_MS - PING_EVERY_MS; t += PING_EVERY_MS) {
        sdk.retryCount++;
        vi.advanceTimersByTime(PING_EVERY_MS);
      }
      expect(calls.close).toEqual([]);
    });

    it("does not count the time a page slept", () => {
      const { room, calls, sdk, fire } = fakeRoom();
      new ConnectionWatch(room);
      sdk.readyState = 1;
      fire.drop(1006);
      vi.advanceTimersByTime(PING_EVERY_MS);
      // The page sleeps: timers do not run, then the clock jumps and one check runs.
      vi.setSystemTime(Date.now() + 20_000);
      vi.advanceTimersByTime(PING_EVERY_MS);
      expect(calls.close).toEqual([]);
      vi.advanceTimersByTime(HUNG_TRY_MS - PING_EVERY_MS * 2);
      expect(calls.close).toEqual([]);
    });

    it("reports 4003 while reconnecting as refused, otherwise as before", () => {
      const refused = fakeRoom();
      const a = new ConnectionWatch(refused.room);
      refused.fire.drop(1006);
      refused.fire.leave(4003);
      expect(a.status).toEqual({ state: "lost", reason: "refused" });
      expect(vi.getTimerCount()).toBe(0);

      const late = fakeRoom();
      const b = new ConnectionWatch(late.room);
      late.fire.drop(1006);
      vi.advanceTimersByTime(RECONNECT_TRY_MS);
      late.fire.leave(4003);
      expect(b.status).toEqual({ state: "lost", reason: "failed" });

      const online = fakeRoom();
      const c = new ConnectionWatch(online.room);
      online.fire.leave(4003);
      expect(c.status).toEqual({ state: "lost", reason: "failed" });

      const replaced = fakeRoom();
      const d = new ConnectionWatch(replaced.room);
      replaced.fire.drop(1006);
      replaced.fire.leave(CLOSE_REPLACED);
      expect(d.status).toEqual({ state: "lost", reason: "replaced" });
    });
  });
});

describe("isTryHung", () => {
  it("needs HUNG_TRY_MS of stillness and a connecting or open socket", () => {
    expect(HUNG_TRY_MS).toBe(2000 + STALL_MS);
    expect(isTryHung(HUNG_TRY_MS - 1, 1)).toBe(false);
    expect(isTryHung(HUNG_TRY_MS, 1)).toBe(true);
    expect(isTryHung(HUNG_TRY_MS, 0)).toBe(true);
    expect(isTryHung(HUNG_TRY_MS, 2)).toBe(false);
    expect(isTryHung(HUNG_TRY_MS, 3)).toBe(false);
    expect(isTryHung(HUNG_TRY_MS, undefined)).toBe(false);
  });
});

describe("mayRejoinAgain", () => {
  it("allows the first time and then one a minute", () => {
    expect(mayRejoinAgain(null, 1000)).toBe(true);
    expect(mayRejoinAgain(Number.NaN, 1000)).toBe(true);
    expect(mayRejoinAgain(1000, 1000 + AUTO_REJOIN_GAP_MS - 1)).toBe(false);
    expect(mayRejoinAgain(1000, 1000 + AUTO_REJOIN_GAP_MS)).toBe(true);
    expect(AUTO_REJOIN_GAP_MS).toBe(60_000);
  });
});

describe("retakePlace", () => {
  /** A promise the test settles by hand. */
  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
  }
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  /** Deps that record every call; the answers and the waits are settled by the test, in order. */
  function setup(opts: { lastRejoinAt?: number | null; leaving?: boolean } = {}) {
    const asks: Array<ReturnType<typeof deferred<boolean>>> = [];
    const waits: Array<{ ms: number; gate: ReturnType<typeof deferred<void>> }> = [];
    const state = { leaving: opts.leaving ?? false };
    const calls = { enter: [] as number[], fail: 0 };
    const deps: RetakeDeps = {
      ask: () => {
        const d = deferred<boolean>();
        asks.push(d);
        return d.promise;
      },
      leaving: () => state.leaving,
      lastRejoinAt: () => opts.lastRejoinAt ?? null,
      now: () => 5000,
      wait: (ms) => {
        const gate = deferred<void>();
        waits.push({ ms, gate });
        return gate.promise;
      },
      enter: (now) => calls.enter.push(now),
      fail: () => calls.fail++,
    };
    return { deps, asks, waits, state, calls };
  }

  it("R1: a first yes enters at once, without waiting or asking again", async () => {
    const t = setup();
    const result = retakePlace(t.deps);
    t.asks[0].resolve(true);
    expect(await result).toBe("entered");
    expect(t.calls.enter).toEqual([5000]);
    expect(t.asks).toHaveLength(1);
    expect(t.waits).toHaveLength(0);
    expect(t.calls.fail).toBe(0);
  });

  it("R2: a first no waits RESUME_RETRY_MS, then asks once more and a yes enters", async () => {
    const t = setup();
    const result = retakePlace(t.deps);
    t.asks[0].resolve(false);
    await flush();
    expect(t.waits.map((w) => w.ms)).toEqual([RESUME_RETRY_MS]);
    expect(t.asks).toHaveLength(1); // the second question waits for the wait
    t.waits[0].gate.resolve();
    await flush();
    expect(t.asks).toHaveLength(2);
    t.asks[1].resolve(true);
    expect(await result).toBe("entered");
    expect(t.calls.enter).toEqual([5000]);
    expect(t.calls.fail).toBe(0);
  });

  it("R3: two noes fail, and there is no third question", async () => {
    const t = setup();
    const result = retakePlace(t.deps);
    t.asks[0].resolve(false);
    await flush();
    t.waits[0].gate.resolve();
    await flush();
    t.asks[1].resolve(false);
    expect(await result).toBe("failed");
    expect(t.asks).toHaveLength(2);
    expect(t.waits).toHaveLength(1);
    expect(t.calls.fail).toBe(1);
    expect(t.calls.enter).toEqual([]);
  });

  it("R4: a lobby entered by itself less than a minute ago is not asked about", async () => {
    const t = setup({ lastRejoinAt: 5000 - AUTO_REJOIN_GAP_MS + 1 });
    expect(await retakePlace(t.deps)).toBe("failed");
    expect(t.asks).toHaveLength(0);
    expect(t.calls.fail).toBe(1);
  });

  it("R5: the player pressed the lobby button while the server was asked: a late yes enters nothing", async () => {
    const t = setup();
    const result = retakePlace(t.deps);
    t.state.leaving = true;
    t.asks[0].resolve(true);
    expect(await result).toBe("left");
    expect(t.calls.enter).toEqual([]);
    expect(t.calls.fail).toBe(0);
    expect(t.waits).toHaveLength(0);
  });

  it("R6: the player pressed it during the wait: no second question, nothing shown", async () => {
    const t = setup();
    const result = retakePlace(t.deps);
    t.asks[0].resolve(false);
    await flush();
    t.state.leaving = true;
    t.waits[0].gate.resolve();
    expect(await result).toBe("left");
    expect(t.asks).toHaveLength(1);
    expect(t.calls.enter).toEqual([]);
    expect(t.calls.fail).toBe(0);
  });

  it("R9: the player pressed it while the second question was out: a late yes or a late no does nothing", async () => {
    for (const answer of [true, false]) {
      const t = setup();
      const result = retakePlace(t.deps);
      t.asks[0].resolve(false);
      await flush();
      t.waits[0].gate.resolve();
      await flush();
      expect(t.asks).toHaveLength(2);
      t.state.leaving = true;
      t.asks[1].resolve(answer);
      expect(await result).toBe("left");
      expect(t.calls.enter).toEqual([]);
      expect(t.calls.fail).toBe(0);
    }
  });

  it("R7: already in the lobby choice from the start: nothing is done", async () => {
    const t = setup({ leaving: true });
    expect(await retakePlace(t.deps)).toBe("left");
    expect(t.asks).toHaveLength(0);
    expect(t.waits).toHaveLength(0);
    expect(t.calls.fail).toBe(0);
    expect(t.calls.enter).toEqual([]);
  });

  it("R10: a question that throws is a no: asked once more, then the failure is shown", async () => {
    const t = setup();
    const asked: number[] = [];
    t.deps.ask = () => {
      asked.push(1);
      return Promise.reject(new Error("network"));
    };
    const result = retakePlace(t.deps);
    await flush();
    t.waits[0].gate.resolve();
    expect(await result).toBe("failed");
    expect(asked).toHaveLength(2);
    expect(t.calls.fail).toBe(1);
    expect(t.calls.enter).toEqual([]);
  });

  it("R8: the second question comes after a moment short enough not to hold the error screen back much", () => {
    // Long enough for the old socket's close to reach the server (tens of ms), short enough that every long drop,
    // which ends in this question, shows its screen about that much later.
    expect(RESUME_RETRY_MS).toBeGreaterThanOrEqual(500);
    expect(RESUME_RETRY_MS).toBeLessThanOrEqual(3000);
  });
});

describe("reloadWhenRestored", () => {
  it("U1: reloads for a page restored from the cache (persisted), not for a fresh load", () => {
    const target = new EventTarget();
    const reload = vi.fn();
    reloadWhenRestored(target, reload);
    target.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: false }));
    expect(reload).not.toHaveBeenCalled();
    target.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    target.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
