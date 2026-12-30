/* The pager's arithmetic, on its own so it can be TESTED.
 *
 * It lived in QuestionsList.tsx, and node --test --experimental-strip-types
 * cannot load a .tsx at all (JSX is not type-stripping), which is why most
 * of this suite is source-grep. A pure function about off-by-ones deserves
 * better than a regex over its own source, so it lives here. */

/** How many questions a page of My Queries holds. */
export const QUESTIONS_PAGE = 10;

/**
 * The page numbers to render: `‹ 1 … 4 5 6 … 12 ›`.
 *
 * PM 2026-12-30: every page used to get a button of its own. Ten of them -
 * 100 queries - already overflow a 375px phone at 32px a chip plus 6px
 * gaps, and this is a mobile-first app, so the row stopped being a pager
 * long before the number of pages got silly.
 *
 * The current page's neighbours, always the first and the last, and never
 * more than seven chips (~250px). A "gap" is a rendered ellipsis, never a
 * button: there is no single page it would go to.
 */
export function pageWindow(current: number, total: number): (number | "gap")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | "gap")[] = [1];
  const lo = Math.max(2, current - 1);
  const hi = Math.min(total - 1, current + 1);
  /* Only when it actually hides something: a gap standing in for one page
     is longer than the page it replaced. */
  if (lo > 2) out.push("gap");
  for (let n = lo; n <= hi; n++) out.push(n);
  if (hi < total - 1) out.push("gap");
  out.push(total);
  return out;
}
