/* PM 2026-12-29: "Library still doesn't have personalisation line" - after
   the commit that guarantees every pick carries one.

   That fix was real, and it was incomplete. It filled the gap where a pick
   is BUILT (whyRecommended ?? usefulFor), so every fresh pick now has a
   line. But a pick that is HYDRATED from its persisted row took a
   different path:

     source: (p.source as Pick["source"]) ?? { ...legacy stub... }

   A stored source was handed straight back. The library's row was written
   BEFORE the fix, with whyRecommended null, so the cached list kept the
   hole for as long as it survived - and the screen looked unchanged.

   Run: node --test --experimental-strip-types tests/unit/hydrated-pick-keeps-its-reason.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const SRC = readFileSync(
  new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const BLOCK = SRC.slice(SRC.indexOf("A STORED SOURCE IS NOT NECESSARILY A COMPLETE ONE"),
                        SRC.indexOf("picksByRequest.set(reqId, list);"));

describe("a stored source is no longer trusted to be complete", () => {
  test("the blanket pass-through is gone", () => {
    assert.ok(!/source: \(p\.source as Pick\["source"\]\) \?\? \{/.test(SRC),
      "the ?? that handed back a null whyRecommended must be gone");
  });

  test("a stored source WITH a reason is returned untouched", () => {
    /* Rows written since the fix already carry rating, review count and
       summary - they must not be rebuilt or have anything overwritten. */
    assert.match(BLOCK, /return stored\.whyRecommended \? stored : \{ \.\.\.stored, whyRecommended: why \};/);
  });

  test("and one WITHOUT gets the same fallback the legacy stub uses", () => {
    /* PM 2026-12-29: with one exclusion. The pick's stored reason is the
       Picks writer's sentence, and when a place has no recorded qualities
       that sentence is the literal "close to you" - the string persist.ts
       uses to satisfy the NOT NULL. A library's popup led with "Close to
       you." as its personalisation reason. A storage fallback is not an
       answer to "why am I seeing this", so it is dropped. */
    assert.match(BLOCK, /const storedReason = \(p\.reason \?\? ""\)\.trim\(\);/);
    assert.match(BLOCK, /const why = personalisationLine\(p\.name\)\s*\n\s*\?\? \(storedReason && !isGenericReason\(storedReason\) \? storedReason : null\);/);
  });

  test("the legacy stub still exists for rows with no source at all", () => {
    assert.match(BLOCK, /name: "Ally curation"/);
    assert.match(BLOCK, /whyRecommended: why,/);
  });
});

describe("nothing is invented to fill it", () => {
  test("the fallback is the pick's OWN reason, not a generic sentence", () => {
    /* p.reason is the line Ally already wrote for this pick from fetched
       facts (constitution 1). No new claim is made about the place. */
    assert.match(BLOCK, /\? storedReason : null/,
      "what survives is the pick's own stored line, never a new one");
    assert.ok(!/whyRecommended: "/.test(BLOCK),
      "no hard-coded sentence may be substituted");
    /* And dropping the fallback must leave NOTHING, not a replacement:
       Trust.tsx renders no element when there is no line. */
    assert.ok(!/isGenericReason\(storedReason\) \? "/.test(BLOCK),
      "a dropped fallback is not swapped for another sentence");
  });

  test("the confidence reason keeps its own separate fallback", () => {
    assert.match(BLOCK, /confidenceReason: p\.reason \|\| "Curated for you from live city data"/);
  });
});
