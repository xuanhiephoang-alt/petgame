import { BOSS, WILD_AGGRO_MS, WILD_CHASE_SPEED_FACTOR, distance, getSpecies, type NavBody, type NavGrid, type Vec2 } from "@petgame/shared";

/**
 * Tuning of the path planner (see docs/design/pals.md, "Đi vòng cây, đá"). Server-only numbers, not
 * game balance: they bound the CPU cost of finding ways around trees.
 */
export const PATHING = {
  /** Cells one search may expand: finds 99% of the ways a 15 px body has, caps the cost of a hopeless one. */
  maxNodes: 1500,
  /**
   * Cells all searches of one tick may expand together (about 3 ms). The first search of a tick always runs, even when
   * maxNodes alone is over it; the rest stop once the budget would be passed.
   */
  tickBudget: 3000,
  /** Searches per tick: bounds the smoothing cost and spreads a crowd of requests over a few ticks. */
  searchesPerTick: 8,
  /** Wait before a pal may search again after a path was found (ms). */
  retryMs: 500,
  /** Wait before a pal may search again after a search found nothing (ms). */
  failRetryMs: 2000,
  /** The goal moving this far from where the path was made asks for a new path (3 cells). */
  repathPx: 48,
  /**
   * A goal that moves this far between two calls of steer was not walking: it is a new one (another target, a player sent
   * home after a faint, a teleport), and the old path is void. Must be larger than the fastest step of any goal: a dashing
   * player moves 26 px a tick (52 if a tick is late), the boss's stomp shoves 44 px.
   */
  goalJumpPx: 96,
  /** Ticks of hardly moving (under 30% of a step) that count as stuck (0.3 s). */
  stuckTicks: 6,
  /** Waypoints a pal may skip ahead when it can already see a later one. */
  lookahead: 2,
  /** Moved this far between two calls it was displaced (jumped home, teleported): the old path is void. */
  jumpPx: 64,
  /** A request whose pal has not called steer for this long (ms) is dropped: it stopped chasing. */
  staleMs: 250,
} as const;

/** Same keys as PATHING with plain numbers, so tests can pass a different table. */
export type PathLimits = Readonly<Record<keyof typeof PATHING, number>>;

export interface Walker extends NavBody {
  /** This close to its goal it is "there" (bite or hit range, trailing distance): no path, it walks straight as before. */
  goalRadius: number;
  /** Pixels it walks this tick (speed × dt): moving less than 30% of it counts toward being stuck. */
  step: number;
  /**
   * Longest path (px, from where it stands through every waypoint) worth walking; a longer one counts as
   * no way: it walks straight as before and asks again after failRetryMs. No limit when absent.
   */
  maxPath?: number;
}

/** Length of the way from `from` through every point of `path`. */
function pathLength(from: Vec2, path: readonly Vec2[]): number {
  let len = 0;
  let x = from.x;
  let y = from.y;
  for (const p of path) {
    len += Math.hypot(p.x - x, p.y - y);
    x = p.x;
    y = p.y;
  }
  return len;
}

/** Longest chase path worth walking toward a goal `straight` px away (see BOSS.chaseDetourFactor). */
export function detourLimit(straight: number, rule: { factor: number; extra: number; max: number }): number {
  return Math.min(rule.max, Math.max(straight * rule.factor, straight + rule.extra));
}

/**
 * The boss's limit on detours while chasing: at most what it walks in one anger (speed × WILD_CHASE_SPEED_FACTOR ×
 * WILD_AGGRO_MS, 45 × 1.8 × 8 s = 648 px). Built from the tables, so a changed speed changes it with them.
 */
export const BOSS_DETOUR = {
  factor: BOSS.chaseDetourFactor,
  extra: BOSS.chaseDetourExtra,
  max: (getSpecies(BOSS.speciesId).speed * WILD_CHASE_SPEED_FACTOR * WILD_AGGRO_MS) / 1000,
};

/** What `isNewGoal` needs to know of the previous call. */
export interface GoalMemory {
  purpose: string;
  goal: Vec2;
  /** Where the goal was when the path was made. */
  pathGoal: Vec2;
  hasPath: boolean;
  lastSteerAt: number;
  /** There was a previous call at all. */
  known: boolean;
}

/**
 * Whether the goal is a new one rather than the old one moving on: another purpose (chasing → walking home), a jump
 * between two calls too far for anything to walk (goalJumpPx), or a quiet gap (staleMs) after which the goal is no
 * longer where the path was made for (repathPx). The first call is never a new goal.
 */
export function isNewGoal(prev: GoalMemory, purpose: string, goal: Vec2, now: number, lim: PathLimits): boolean {
  if (!prev.known) return false;
  if (purpose !== prev.purpose) return true;
  if (distance(goal, prev.goal) > lim.goalJumpPx) return true;
  return now - prev.lastSteerAt > lim.staleMs && prev.hasPath && distance(goal, prev.pathGoal) > lim.repathPx;
}

/** Server-only path state of one pal. Positions are copied, never references to schema objects. */
interface Track {
  path?: Vec2[];
  next: number;
  /** Where the goal was when the path was made. */
  pathGoal: Vec2;
  lastPos: Vec2;
  hasLast: boolean;
  lastSteerAt: number;
  stuck: number;
  /** The path exists because the pal got stuck: walk it to the end, no straight-line shortcut. */
  forced: boolean;
  nextSearchAt: number;
  /** Where the goal was at the latest call and what for ("chase", "home", ...), to tell a new goal from a moving one. */
  lastGoal: Vec2;
  purpose: string;
  /** The latest question, reused for the search when its turn comes. */
  query: { from: Vec2; goal: Vec2; walker: Walker };
}

/**
 * Decides when a chasing pal needs a way around trees and rocks and hands out the waypoints.
 * `steer` is called every tick by each pal that is heading somewhere; the searches it asks for
 * wait in a first-come queue that `run` serves within a per-tick budget.
 */
export class PathPlanner {
  private tracks = new Map<string, Track>();
  private queue = new Set<string>();
  /** What the last `run` cost, for tests. */
  lastRun = { searches: 0, expanded: 0, refused: 0 };

  /** `nav` is the grid this planner searches; GameRoom shares it for fleeing pals. */
  constructor(readonly nav: NavGrid, private limits: PathLimits = PATHING) {}

  /**
   * The point `key` should walk to this tick: `goal` itself (straight, as before) or a waypoint
   * around whatever is in the way. `walker.step` is the distance it walks this tick. `purpose` names what the walk is for
   * ("chase", "home", "follow", "fight"): a new purpose, or a goal that jumped, drops the old path and may search at once.
   */
  steer(key: string, pos: Vec2, goal: Vec2, walker: Walker, now: number, purpose = ""): Vec2 {
    let t = this.tracks.get(key);
    if (!t) {
      t = {
        next: 0,
        pathGoal: { x: 0, y: 0 },
        lastPos: { x: pos.x, y: pos.y },
        hasLast: false,
        lastSteerAt: now,
        stuck: 0,
        forced: false,
        nextSearchAt: 0,
        lastGoal: { x: goal.x, y: goal.y },
        purpose,
        query: { from: { x: 0, y: 0 }, goal: { x: 0, y: 0 }, walker: { radius: 0, sea: false, goalRadius: 0, step: 0, maxPath: undefined } },
      };
      this.tracks.set(key, t);
    }
    const lim = this.limits;
    const inReach = distance(pos, goal) <= walker.goalRadius;

    // Sampled before anything is written: a new goal voids the old path and the wait before the next search.
    const fresh = isNewGoal(
      { purpose: t.purpose, goal: t.lastGoal, pathGoal: t.pathGoal, hasPath: !!t.path, lastSteerAt: t.lastSteerAt, known: t.hasLast },
      purpose,
      goal,
      now,
      lim,
    );
    t.lastGoal.x = goal.x;
    t.lastGoal.y = goal.y;
    t.purpose = purpose;
    if (fresh) {
      this.drop(t);
      this.queue.delete(key);
      t.stuck = 0;
      t.nextSearchAt = now;
    }

    if (t.hasLast) {
      const moved = distance(pos, t.lastPos);
      if (moved > lim.jumpPx) {
        this.drop(t);
        t.stuck = 0;
      } else if (now - t.lastSteerAt > lim.staleMs) {
        t.stuck = 0; // it stood still for other reasons (stunned, casting): not stuck
      } else if (moved < walker.step * 0.3 && !inReach) {
        t.stuck += 1;
      } else {
        t.stuck = 0;
      }
    }
    t.hasLast = true;
    t.lastPos.x = pos.x;
    t.lastPos.y = pos.y;
    t.lastSteerAt = now;

    if (inReach) {
      this.drop(t);
      this.queue.delete(key);
      return goal;
    }
    if (t.stuck >= lim.stuckTicks && !t.path) t.forced = true;
    if (!t.forced && this.nav.lineClear(pos, goal, walker, walker.goalRadius)) {
      this.drop(t);
      this.queue.delete(key);
      return goal;
    }

    const path = t.path;
    if (path) {
      const near = Math.max(4, walker.step);
      while (t.next < path.length && distance(pos, path[t.next]) <= near) t.next++;
      for (let i = 0; i < lim.lookahead && t.next + 1 < path.length && this.nav.lineClear(pos, path[t.next + 1], walker); i++) t.next++;
      if (t.next >= path.length) this.drop(t);
    }

    const needs = !t.path || distance(goal, t.pathGoal) > lim.repathPx || t.stuck >= lim.stuckTicks;
    if (needs && now >= t.nextSearchAt) {
      t.query.from.x = pos.x;
      t.query.from.y = pos.y;
      t.query.goal.x = goal.x;
      t.query.goal.y = goal.y;
      const w = t.query.walker;
      w.radius = walker.radius;
      w.sea = walker.sea;
      w.goalRadius = walker.goalRadius;
      w.step = walker.step;
      w.maxPath = walker.maxPath;
      this.queue.add(key);
    }
    return t.path ? t.path[t.next] : goal;
  }

  /** Serves queued searches first come, first served, within the per-tick limits. */
  run(now: number): void {
    const lim = this.limits;
    let searches = 0;
    let expanded = 0;
    let refused = 0;
    for (const key of this.queue) {
      if (searches >= lim.searchesPerTick || (searches > 0 && expanded + lim.maxNodes > lim.tickBudget)) break;
      this.queue.delete(key);
      const t = this.tracks.get(key);
      if (!t || now - t.lastSteerAt > lim.staleMs) continue;
      const q = t.query;
      const result = this.nav.findPath(q.from, q.goal, {
        radius: q.walker.radius,
        sea: q.walker.sea,
        goalRadius: q.walker.goalRadius,
        maxNodes: lim.maxNodes,
      });
      searches++;
      expanded += result.expanded;
      t.stuck = 0;
      const tooLong =
        result.status === "found" && q.walker.maxPath !== undefined && pathLength(q.from, result.path) > q.walker.maxPath;
      if (tooLong) {
        this.drop(t);
        t.nextSearchAt = now + lim.failRetryMs;
        refused++;
      } else if (result.status === "found" && result.path.length > 0) {
        t.path = result.path;
        t.next = 0;
        t.pathGoal.x = q.goal.x;
        t.pathGoal.y = q.goal.y;
        t.nextSearchAt = now + lim.retryMs;
      } else {
        this.drop(t);
        t.nextSearchAt = now + (result.status === "found" ? lim.retryMs : lim.failRetryMs);
      }
    }
    this.lastRun.searches = searches;
    this.lastRun.expanded = expanded;
    this.lastRun.refused = refused;
  }

  /** Drops everything known about `key` (pal removed, caught, released). */
  forget(key: string): void {
    this.tracks.delete(key);
    this.queue.delete(key);
  }

  has(key: string): boolean {
    return this.tracks.has(key);
  }

  /** The waypoints `key` is walking, for tests. */
  waypoints(key: string): readonly Vec2[] | undefined {
    return this.tracks.get(key)?.path;
  }

  private drop(t: Track) {
    t.path = undefined;
    t.next = 0;
    t.forced = false;
  }
}
