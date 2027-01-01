/* PM 2026-12-30, four faults in the Queries pager, reviewed together.

   #1 Every page got a button of its own. Ten of them - 100 queries - do
      not fit a 375px phone, so the row stopped being a pager well before
      the page count got silly.
   #2 The tab switch reset the page in useEffect, which runs AFTER paint:
      switching from page 3 showed page 3 of the NEW tab for a frame. The
      same mistake as the twenty-second Dismiss - state that belongs in the
      handler, put where it runs later.
   #3 The pager sits below ten cards, so clicking "2" left the person at
      the bottom of the screen, reading the END of page 2.
   #4 The page lived only in the component's head, so /chats#q-<id> (the
      link after asking) silently did nothing when the question was on page
      2, and leaving and coming back lost the page.

   The URL carries the page via history.replaceState, NOT useSearchParams:
   in the App Router that deopts the whole route to client rendering unless
   wrapped in Suspense, which is a worse regression than the bug on a
   mobile-first screen. A pager needs no shareable link.

   Run: node --test --experimental-strip-types tests/unit/queries-pager.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { pageWindow, QUESTIONS_PAGE } from "../../src/frontend/lib/pager.ts";

const LIST = readFileSync(
  new URL("../../src/frontend/app/(app)/chats/QuestionsList.tsx", import.meta.url), "utf8");

/* THE CODE, WITHOUT THE PROSE ABOUT IT.
   Five times now a comment naming the thing that was removed has failed
   the test asserting it was removed - the comments here deliberately quote
   the old useEffect and the useSearchParams that must not be used, and a
   grep over the raw file reads those as the code still being there. */
const CODE = LIST.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("#1 the pager fits a phone", () => {
  test("a short list shows every page, three at most", () => {
    assert.deepEqual(pageWindow(1, 1), [1]);
    assert.deepEqual(pageWindow(3, 7), [3, 4, 5]);
    assert.deepEqual(pageWindow(1, 3), [1, 2, 3]);
  });

  test("a long one slides: right arrow takes 1 2 3 to 2 3 4 to 3 4 5", () => {
    assert.deepEqual(pageWindow(1, 12), [1, 2, 3]);
    assert.deepEqual(pageWindow(2, 12), [2, 3, 4]);
    assert.deepEqual(pageWindow(3, 12), [3, 4, 5]);
    assert.deepEqual(pageWindow(6, 12), [6, 7, 8]);
  });

  test("no window has more than three chips, at any page of any length", () => {
    for (const total of [4, 8, 12, 50, 500]) {
      for (let c = 1; c <= total; c++) {
        assert.ok(pageWindow(c, total).length <= 3,
          `page ${c} of ${total} rendered ${pageWindow(c, total).length} chips`);
      }
    }
  });

  test("the ends clamp instead of shrinking: last page shows the last three", () => {
    assert.deepEqual(pageWindow(12, 12), [10, 11, 12]);
    assert.deepEqual(pageWindow(11, 12), [10, 11, 12]);
  });

  test("the current page is always in its own window", () => {
    for (const total of [4, 9, 40]) {
      for (let c = 1; c <= total; c++) {
        assert.ok(pageWindow(c, total).includes(c), `page ${c} of ${total} was not in its window`);
      }
    }
  });

  test("a gap is not a button - there is no one page it would go to", () => {
    assert.match(LIST, /n === "gap" \? \(/);
    assert.match(LIST, /aria-hidden="true"/);
  });
});

describe("#2 the page resets in the handler, not after the paint", () => {
  test("the tab button does both, itself", () => {
    assert.match(LIST, /onClick=\{\(\) => \{ setTab\(t\.key\); go\(1, false\); \}\}/);
  });

  test("and the effect that used to do it is gone", () => {
    assert.ok(!/useEffect\([^)]*setPage\(1\)[^)]*\[tab\]/.test(CODE));
  });
});

describe("#3 a page change goes to the top of the list", () => {
  test("the top of the list, not the pager the person just clicked", () => {
    assert.match(LIST, /topRef\.current\?\.scrollIntoView\(\{ block: "start" \}\)/);
    assert.ok(!/pagerRef/.test(CODE), "scrolling the pager into view is a no-op - it is already there");
  });

  test("a tab switch does not yank the page", () => {
    assert.match(LIST, /const go = \(n: number, scroll = true\) =>/);
    assert.match(LIST, /if \(scroll\) topRef/);
  });

  test("every page control goes through go(), so state, URL and scroll agree", () => {
    assert.match(LIST, /onClick=\{\(\) => go\(Math\.max\(1, current - 1\)\)\}/);
    assert.match(LIST, /onClick=\{\(\) => go\(Math\.min\(totalPages, current \+ 1\)\)\}/);
    assert.match(LIST, /onClick=\{\(\) => go\(n\)\}/);
    const body = CODE.slice(CODE.indexOf("export function QuestionsList"));
    const direct = body.match(/setPage\(/g) ?? [];
    assert.equal(direct.length, 3,
      "setPage belongs to go() and the two mount reads - nowhere else");
  });
});

describe("#4 the URL carries the page", () => {
  test("written with replaceState, so Back still leaves the screen", () => {
    assert.match(LIST, /window\.history\.replaceState\(null, "", n > 1 \? `\?page=\$\{n\}` : window\.location\.pathname\)/);
  });

  test("and page 1 drops the parameter rather than pinning ?page=1", () => {
    assert.match(LIST, /n > 1 \? `\?page=\$\{n\}` : window\.location\.pathname/);
  });

  test("read on mount from location, never through useSearchParams", () => {
    assert.match(LIST, /new URLSearchParams\(window\.location\.search\)\.get\("page"\)/);
    assert.ok(!/useSearchParams/.test(CODE),
      "it would deopt the whole route to client rendering without a Suspense boundary");
  });

  test("a stale ?page=9 on a two-page list lands on page 2, not on nothing", () => {
    assert.match(LIST, /setPage\(Math\.min\(n, totalPages\)\)/);
  });

  test("and the shrink clamp that already guarded this is kept", () => {
    assert.match(LIST, /const current = Math\.min\(page, totalPages\);/);
  });

  test("the hash names a question, so it beats a remembered page", () => {
    const effect = LIST.slice(LIST.indexOf("const hash = decodeURIComponent"), LIST.indexOf("}, []);"));
    assert.ok(effect.indexOf("pendingHash.current = hash") < effect.indexOf('.get("page")'),
      "the hash is resolved first and returns");
    assert.match(effect, /return;/);
  });

  test("the hash resolves to the page its card is actually on", () => {
    assert.match(LIST, /setPage\(Math\.floor\(i \/ QUESTIONS_PAGE\) \+ 1\)/);
  });

  test("and the card is scrolled to only once its page has rendered", () => {
    assert.match(LIST, /document\.getElementById\(want\)\?\.scrollIntoView\(\{ block: "start" \}\)/);
    assert.match(LIST, /\}, \[current\]\);/, "after the page change, not during it");
  });
});

describe("the link that was dead still points where it did", () => {
  test("ask/sent links at the question by id, and the card still carries it", () => {
    const sent = readFileSync(
      new URL("../../src/frontend/app/(app)/chats/../ask/sent/page.tsx", import.meta.url), "utf8");
    assert.match(sent, /`\/chats#q-\$\{req\.id\}`/);
    assert.match(LIST, /id=\{`q-\$\{q\.request\.id\}`\}/);
  });

  test("the page size the hash maths uses is the one the list slices by", () => {
    assert.equal(QUESTIONS_PAGE, 10);
    assert.match(LIST, /import \{ pageWindow, QUESTIONS_PAGE \} from "@\/lib\/pager";/,
      "one definition - the arithmetic is testable because it is not in the .tsx");
    assert.match(LIST, /filtered\.slice\(\(current - 1\) \* QUESTIONS_PAGE, current \* QUESTIONS_PAGE\)/);
  });
});
