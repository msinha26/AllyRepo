/* PM 2026-12-30: "the bookmark icon for both of these in the curation
   screen is no longer colored ... if an item is bookmarked in the
   bookmark page, when the user lands on the home page, these bookmarked
   items, their icon should remain colored. Why did it become uncolored?"

   `saved` is computed when a pick is BUILT and then travels with it:

     saved: isSavedPlace(k.result.id) || isSavedPick(`pk-${req.id}-${i}`)

   A rail served from the CACHE is a list built before the bookmark
   existed, so every `saved` on it is a stale false. The same report says
   the positions were correct this time - which is the evidence that the
   cache WAS served, and so exactly when the stale value shows.

   The Bookmarks screen looked right because it asks live.

   Whether something is bookmarked is a fact about the person, not a
   property of the curation, and it changes while the list sits in
   memory - so it is read on the way out, for both of homeRail's paths.

   Run: node --test --experimental-strip-types tests/unit/the-bookmark-icon-stays-filled.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const STORE = readFileSync(
  new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const HOME = readFileSync(
  new URL("../../src/frontend/app/(app)/home/page.tsx", import.meta.url), "utf8");

describe("the bookmark state is read now, not remembered", () => {
  test("there is one function that refreshes it", () => {
    assert.match(STORE, /function withCurrentSavedState\(picks: Pick\[\]\): Pick\[\] \{/);
    assert.match(STORE, /const now = isSavedPick\(p\.id\) \|\| \(p\.placeId \? isSavedPlace\(p\.placeId\) : false\);/);
  });

  test("the CACHED path uses it - the one the report is about", () => {
    assert.match(STORE, /return withCurrentSavedState\(cached\.picks\);/);
  });

  test("and so does the rebuilt path", () => {
    assert.match(STORE, /return withCurrentSavedState\(inTheOrderItWasShown\(id, fresh\)\);/);
  });

  test("both of homeRail's returns go through it", () => {
    const rail = STORE.slice(STORE.indexOf("async function homeRail("));
    const body = rail.slice(0, rail.indexOf("\n}\n"));
    const returns = [...body.matchAll(/return [^;]+;/g)].map((m) => m[0]);
    for (const r of returns) {
      assert.ok(/withCurrentSavedState|buildsInFlight|running|started/.test(r),
        `a rail leaves without a current bookmark state: ${r}`);
    }
  });

  test("an unchanged pick is not needlessly copied", () => {
    assert.match(STORE, /return p\.saved === now \? p : \{ \.\.\.p, saved: now \};/);
  });

  test("a pick with no place is not guessed at", () => {
    assert.match(STORE, /p\.placeId \? isSavedPlace\(p\.placeId\) : false/);
  });
});

describe("both rails on Home show the same truth", () => {
  test("the curation rails read the pick's refreshed flag", () => {
    assert.equal((HOME.match(/saved=\{pk\.saved\}/g) ?? []).length, 2,
      "essentials and for-you");
  });

  test("and the bookmarks rail still asks live, as it always did", () => {
    assert.match(HOME, /saved=\{isSavedPick\(p\.id\)\}/);
  });
});

describe("the two ways a bookmark is recognised", () => {
  test("by the pick, and by the place behind it", () => {
    assert.match(STORE, /export function isSavedPick\(pickId: string\): boolean \{/);
    assert.match(STORE, /export function isSavedPlace\(placeId: string\): boolean \{/);
  });

  test("a rebuilt list renumbers pick ids, so the PLACE is the durable one", () => {
    assert.match(STORE, /const latest = db\(\)\.feedback\.find\(\(f\) =>\s*\n?\s*\(f\.action === "save" \|\| f\.action === "unsave"\) && f\.placeId === placeId\);/);
  });
});
