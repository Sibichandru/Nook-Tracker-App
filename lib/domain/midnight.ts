/**
 * Milliseconds from `now` to the next local midnight; always more than 0.
 * Built from calendar fields, so 23- and 25-hour DST days come out right.
 */
export const msUntilNextMidnight = (now: Date): number =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() -
  now.getTime();
