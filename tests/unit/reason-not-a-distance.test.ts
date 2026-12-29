/* PM 2026-12-29: "For library - close to you is the personalisation reason".
   The Source popup for Kantam Reading Library led with "Close to you." under
   the line that answers "why am I seeing this". That is a distance, and the
   card states the distance twice already.

   WHERE IT COMES FROM. The popup's bold line is source.whyRecommended. On a
   HYDRATED pick (the popup said "as of 2026-12-28" - a stored curation)
   store.ts falls back to the pick's stored `reason`, which is the Picks
   WRITER's sentence built from the place's recorded qualities. A place with
   no qualities gets writeReason's literal "close to you" - the same string
   persist.ts uses as FALLBACK_REASON, because constitution 1 means the
   database refuses a pick with an empty reason.

   A string written to satisfy a NOT NULL is not an answer. The live path
   never shows it (rules, then usefulFor from the place's categories);
   hydration cannot redo that work because the stored row keeps no
   categories, so it must say nothing instead.

   Run: node --test --experimental-strip-types tests/unit/reason-not-a-distance.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const SRC = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const PERSIST = readFileSync(new URL("../../src/frontend/lib/persist.ts", import.meta.url), "utf8");

describe("a storage fallback is never shown as a reason", () => {
  test("the generic reason is recognised, not hardcoded twice", () => {
    assert.match(SRC, /function isGenericReason\(reason: string\): boolean/);
    assert.match(SRC, /=== persist\.FALLBACK_REASON/,
      "it must compare against persist's own constant, so the two cannot drift");
    assert.match(PERSIST, /export const FALLBACK_REASON = "close to you";/);
  });

  test("a hydrated pick whose only reason is the fallback shows no line", () => {
    assert.match(SRC, /\?\? \(storedReason && !isGenericReason\(storedReason\) \? storedReason : null\);/);
  });

  test("a real stored reason still shows", () => {
    /* The guard must drop ONLY the fallback - "quiet, and leafy" is the
       writer describing the place and still answers the question. */
    assert.match(SRC, /const storedReason = \(p\.reason \?\? ""\)\.trim\(\);/);
  });

  test("personalisation still leads when there is any", () => {
    assert.match(SRC, /personalisationLine\(p\.name\)\s*\n?\s*\?\?/);
  });

  test("and the popup renders nothing when there is no line", () => {
    const TRUST = readFileSync(
      new URL("../../src/frontend/components/Trust.tsx", import.meta.url), "utf8");
    assert.match(TRUST, /\{source\.whyRecommended && \(/,
      "no line must mean no element, not an empty bold full stop");
  });
});
