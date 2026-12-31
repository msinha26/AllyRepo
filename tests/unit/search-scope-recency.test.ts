/* PM 2026-12-29: "User bookmarks Mohan footwear displayed for Ras. Then
   navigates to Bookmarks. When the user taps Home and returns, the dropdown
   value is Kavitha and no longer Ras."

   The last gesture - a dropdown pick, a landmark, or a "Where I am now" -
   must survive leaving the page and coming back.

   WHY IT HAPPENED. Hydration restored the persisted search scope only when
   nothing was in memory ("a warm lambda already has it"). A warm lambda has
   A scope, not necessarily the LATEST one: Netlify runs many instances, and
   the one serving the return was warm from an earlier session still holding
   Kavitha. Non-empty was treated as up-to-date.

   Every gesture carries a seq and the persisted row stores it, so recency is
   a comparison, not a guess.

   Run: node --test --experimental-strip-types tests/unit/search-scope-recency.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const SRC = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");

describe("the last 'where' gesture survives a round trip to another page", () => {
  test("hydration adopts the persisted scope when it is NEWER, not only when memory is blank", () => {
    assert.match(SRC, /const persistedSeq = latestSearch\?\.seq \?\? 0;/);
    assert.match(SRC, /const inMemorySeq = meScope\?\.searchSeq \?\? 0;/);
    assert.match(SRC, /\(scopeBlank \|\| persistedSeq > inMemorySeq\) && mayRestore\)/,
      "a newer persisted row must win over a stale warm instance");
  });

  test("a newer area-less row does not downgrade a real area on restore", () => {
    /* PM 2026-12-31: only a deliberate "cleared" (dropdown back to
       "Choose an area") may null the area; a stray null-area event with a
       fresh seq must not flip the dropdown to the city's first area. */
    assert.match(SRC, /const mayRestore = latestSearch\?\.areaId != null \|\| latestSearch\?\.origin === "cleared" \|\| scopeBlank;/);
  });

  test("a warm instance that already holds the newest gesture is left alone", () => {
    /* Strictly greater, never >=: an instance that just took the pick has
       the same seq and must not be rolled back to the row it wrote. */
    assert.doesNotMatch(SRC, /persistedSeq >= inMemorySeq/);
  });

  test("the row it restores carries origin, area, landmark and seq together", () => {
    const block = SRC.slice(SRC.indexOf("if (meScope && latestSearch &&"));
    for (const f of [/searchOrigin = /, /searchAreaId = latestSearch\.areaId/,
                     /searchLandmark = latestSearch\.landmark/, /searchSeq = latestSearch\.seq/]) {
      assert.match(block.slice(0, 900), f, `${f} must be restored with the rest`);
    }
  });

  test("the fetch really is the newest row, so 'latest' means latest", () => {
    const P = readFileSync(new URL("../../src/frontend/lib/persist.ts", import.meta.url), "utf8");
    const fn = P.slice(P.indexOf("export async function fetchLatestSearchEventStrict"));
    assert.match(fn.slice(0, 600), /order=created_at\.desc&limit=1/);
    assert.match(fn.slice(0, 600), /select=origin,area_id,area_name,landmark,seq/,
      "seq must be selected or recency cannot be compared");
  });
});
