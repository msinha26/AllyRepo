/* PM 2026-12-28: "Every source popup for every curation item must have a
   personalisation line, because the curation is shown by AI on the basis
   of some personalisation logic. Do not restrict to mall, cafe, eatery,
   restaurant."

   Sarvajanik Library's popup had no line; Narayan Empire's said "Shopping
   without going far." Root cause: rules.whyRecommended answers from four
   tables - interest, household, essential, explore - and returns NULL for
   anything none of them names. NON_ESSENTIAL_CATEGORIES holds exactly four
   entries, and "library" is in no list at all.

   A second, smaller hole was next to it: `dentist` IS in
   ESSENTIAL_CATEGORIES but had no WHY_ESSENTIAL entry, so every dental
   pick fell through to null too.

   Run: node --test --experimental-strip-types tests/unit/every-pick-has-a-reason.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import * as rules from "../../src/frontend/lib/rules.ts";
import { usefulFor } from "../../src/frontend/lib/format.ts";

const STORE = readFileSync(
  new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");

/* What the pick pipeline now does: the tables lead, usefulFor answers when
   they have nothing. */
const lineFor = (matched: string[], reviewSummary: string | null = null) =>
  rules.whyRecommended({ matched, interestTags: [], householdTags: [] })
  ?? usefulFor(matched, reviewSummary);

describe("EVERY category gets a line - none falls through to nothing", () => {
  test("every ESSENTIAL category", () => {
    for (const c of rules.ESSENTIAL_CATEGORIES) {
      const line = lineFor([c]);
      assert.ok(line && line.trim().length > 0, `"${c}" produced no line`);
    }
  });

  test("every NON-ESSENTIAL category", () => {
    for (const c of rules.NON_ESSENTIAL_CATEGORIES) {
      const line = lineFor([c]);
      assert.ok(line && line.trim().length > 0, `"${c}" produced no line`);
    }
  });

  test("THE REPORTED ONE: a library, which is in neither list", () => {
    const line = lineFor(["library"]);
    assert.ok(line && line.trim().length > 0, "a library must carry a reason");
    assert.match(line, /reading|study|check out/i);
  });

  test("and dentist, which was in the list but had no entry", () => {
    assert.ok(!/^\s*$/.test(lineFor(["dentist"])));
    assert.match(lineFor(["dentist"]), /dentist/i);
  });

  test("a category nobody has ever heard of still gets one", () => {
    assert.equal(lineFor(["locksmith"]), "Somewhere to check out");
  });

  test("no categories at all, and no reviews: still a line", () => {
    assert.equal(lineFor([]), "Somewhere to check out");
  });
});

describe("the line is grounded, never invented", () => {
  test("with no category Ally knows, the API's OWN review summary is used", () => {
    /* A fetched fact, not a guess (constitution 1). */
    assert.equal(lineFor(["locksmith"], "Known for careful restoration work"),
      "Known for careful restoration work");
  });

  test("a known category still beats the review summary", () => {
    assert.match(lineFor(["pharmacy"], "Known for long queues"), /medicine/i);
  });
});

describe("the tables still lead", () => {
  test("a mall keeps its own words, not the generic line", () => {
    assert.match(lineFor(["mall"]), /shopping without going far/i);
  });

  test("the pipeline wires the fallback, and only as a fallback", () => {
    assert.match(STORE, /\}\) \?\? usefulFor\(matched, k\.result\.reviewSummary\);/);
    assert.ok(STORE.indexOf("rules.whyRecommended({") < STORE.indexOf("?? usefulFor(matched"),
      "whyRecommended is asked first");
  });
});
