/**
 * The order the store keeps expenses in. Pure: the capture smoke loads this
 * under plain node.
 */

type Dated = { date: string; time: string };

/** Newest first, matching the repo's `ORDER BY date DESC, time DESC`. */
export const sortExpenses = (a: Dated, b: Dated): number => {
  if (a.date !== b.date) return a.date > b.date ? -1 : 1;
  if (a.time !== b.time) return a.time > b.time ? -1 : 1;
  return 0;
};

/**
 * New rows merged into the store's list, newest first. The sort is stable, so
 * new rows go ahead of existing ones with the same date and time, and keep
 * their own order among themselves.
 */
export const withNewRows = <T extends Dated>(fresh: T[], existing: T[]): T[] =>
  [...fresh, ...existing].sort(sortExpenses);
