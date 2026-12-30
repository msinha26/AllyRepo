/* PM 2026-12-30: the stored profile summary says "that is why you moved
   to Delhi". She moved to ANAND - `City they are settling in: Anand` sits
   four lines above it in the very same block.

   The summary is her own dictated words, transcribed from speech, and it
   carries whatever she said including a slip like that one. Ally does not
   rewrite a person's own statement, so the summary goes in untouched and
   the model is told which half of a disagreement is the record: the
   structured fields.

   A named contradiction beats a general caution, so when the summary
   mentions a city that is NOT the one they are settling in, the context
   points at it by name.

   Run: node --test --experimental-strip-types tests/unit/fields-beat-the-summary.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");

describe("the structured fields are the record", () => {
  test("the context says so, in the block itself", () => {
    assert.match(STORE, /WHERE IT DISAGREES WITH THE FIELDS ABOVE, "\s*\n?\s*\+ "THE FIELDS ARE RIGHT/);
    assert.match(STORE, /they are the record, the summary is a retelling/);
  });

  test("and the summary still goes in untouched", () => {
    assert.match(STORE, /`Their own profile summary: \$\{p\.summaryPrivate\.slice\(0, 600\)\}`/,
      "Ally does not rewrite what the person said");
  });

  test("a contradicting city is pointed at by name", () => {
    assert.match(STORE, /summaryNamesAnotherCity\(p\.summaryPrivate, cityName\)/);
    assert.match(STORE, /they are settling in \$\{cityName\}/);
  });
});

describe("it cannot cry wolf", () => {
  test("only cities Ally knows count, so a stray word is not a city", () => {
    assert.match(STORE, /for \(const c of cities\.CITIES\)/);
    assert.match(STORE, /\\\\b\$\{low\.replace/, "matched as a whole word");
  });

  test("their own city is never flagged", () => {
    assert.match(STORE, /if \(!low \|\| low === mine \|\| from\.includes\(low\)\) continue;/);
  });

  test("nor is the place they moved FROM - a summary naming it is normal", () => {
    assert.match(STORE, /const from = \(profile\(\)\.movedFrom \?\? ""\)\.toLowerCase\(\);/);
  });

  test("and with nothing to flag it adds no line at all", () => {
    assert.match(STORE, /: null,\s*\n\s*p\.summaryPrivate \? `Their own profile summary/);
  });
});
