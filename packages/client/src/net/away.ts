/**
 * What to tell the server about the page being hidden or shown (T24b): "away" once when it goes to the background,
 * "back" once when it is in front again, nothing when there is nothing new to say or no connection to say it on.
 * `told` is whether the server was last told "away" on this connection.
 */
export function awayIntent(hidden: boolean, online: boolean, told: boolean): "away" | "back" | undefined {
  if (!online) return undefined;
  if (hidden && !told) return "away";
  if (!hidden && told) return "back";
  return undefined;
}
