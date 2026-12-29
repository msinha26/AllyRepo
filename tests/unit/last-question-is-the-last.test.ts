/* PM 2026-12-29: "Last question section in the home page must have the
   latest or last question entered by the user in the homepage chatbot."

   It showed "yst" from 28 Dec while the Queries list, on the same data, led
   with a question from 29 Dec.

   WHY. Home read requests[0], and myRequests() does a filter and nothing
   else - so that was whatever happened to sit first in the array: insertion
   order on a warm process, row order on a hydrated one. It was never
   ordered by time, which is the one thing "last" means here.

   Run: node --test --experimental-strip-types tests/unit/last-question-is-the-last.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const PAGE = readFileSync(
  new URL("../../src/frontend/app/(app)/home/page.tsx", import.meta.url), "utf8");
const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");

describe("'last' means last", () => {
  test("the card no longer takes whatever is first in the array", () => {
    assert.doesNotMatch(PAGE, /const latest = requests\[0\];/,
      "array position is not a time");
  });

  test("it picks the newest by createdAt", () => {
    assert.match(PAGE, /r\.createdAt > best\.createdAt \? r : best/);
  });

  test("myRequests still does no ordering of its own - this is why", () => {
    const fn = STORE.slice(STORE.indexOf("export function myRequests()"),
                           STORE.indexOf("export function myRequests()") + 220);
    assert.doesNotMatch(fn, /\.sort\(/,
      "if this ever starts sorting, the comment on Home needs revisiting");
  });
});

describe("a continuing chat shows what was asked LAST, not what opened it", () => {
  test("Home collapses per session, the way the Queries list does", () => {
    assert.match(PAGE, /if \(!r\.sessionId\) return true;/);
    assert.match(PAGE, /\.reduce\(\(a, b\) => \(a\.createdAt >= b\.createdAt \? a : b\)\)/);
  });

  test("and Queries does the same, so the two screens cannot disagree", () => {
    const fn = STORE.slice(STORE.indexOf("export function myQuestions()"));
    assert.match(fn.slice(0, 900), /if \(!r\.sessionId\) return true;/);
    assert.match(fn.slice(0, 900), /\.reduce\(\(a, b\) => \(a\.createdAt >= b\.createdAt \? a : b\)\)/);
  });

  test("Home's own cached rails are still excluded from 'questions'", () => {
    assert.match(PAGE, /!isHomeListRequest\(r\.id\)/,
      "nobody asked those - they must never become the last question");
  });
});
