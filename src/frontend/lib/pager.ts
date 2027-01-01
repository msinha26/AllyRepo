/* The pager's arithmetic, on its own so it can be TESTED.
 *
 * It lived in QuestionsList.tsx, and node --test --experimental-strip-types
 * cannot load a .tsx at all (JSX is not type-stripping), which is why most
 * of this suite is source-grep. A pure function about off-by-ones deserves
 * better than a regex over its own source, so it lives here. */

/** How many questions a page of My Queries holds. */
export const QUESTIONS_PAGE = 10;

/**
 * The page numbers to render: a sliding window of at most THREE chips -
 * `‹ 1 2 3 ›`, and the right arrow slides it to `2 3 4`, then `3 4 5`.
 *
 * PM 2027-01-01: every list used to render a button per page - 30 pages
 * meant 30 chips on one row, which is not how pagers behave. The window
 * leads with the current page (clamped so the first page shows 1 2 3 and
 * the last shows total-2 total-1 total), so the arrows always reveal the
 * next three in that direction.
 */
export function pageWindow(current: number, total: number): number[] {
  if (total <= 3) return Array.from({ length: total }, (_, i) => i + 1);
  const lo = Math.min(Math.max(current, 1), total - 2);
  return [lo, lo + 1, lo + 2];
}
