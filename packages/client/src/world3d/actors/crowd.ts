/** Someone the detailed model could go to. */
export interface Onlooker {
  /** Distance to the player (px). */
  readonly away: number;
  readonly root: { readonly visible: boolean };
  detail(on: boolean): void;
}

const nearest: Onlooker[] = [];

/** Gives the detailed model to the `count` nearest within `reach` px, the light one to the rest. */
export function shareDetail(crowd: Iterable<Onlooker>, count: number, reach: number): void {
  nearest.length = 0;
  for (const one of crowd) {
    if (!one.root.visible) continue;
    if (one.away > reach) {
      one.detail(false);
      continue;
    }
    let place = nearest.length;
    for (; place > 0 && nearest[place - 1].away > one.away; place--) nearest[place] = nearest[place - 1];
    nearest[place] = one;
    if (nearest.length > count) nearest.pop()!.detail(false);
  }
  for (const one of nearest) one.detail(true);
  nearest.length = 0;
}
