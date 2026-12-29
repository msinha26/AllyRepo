/* PM 2026-12-29: "The source popup for shoe stores such as Mohan footwear,
   Vishal Boot House shows personalised reason - 'Somewhere to buy clothes.'
   This is incorrect."

   It was. places.ts files clothing_store AND shoe_store under one Ally
   category, `clothing`, and the reason was written once per CATEGORY - so a
   shoe shop inherited a sentence about clothes.

   A category phrase can only say what its members have in common. The fix
   is to let the SPECIFIC fetched type answer when it can. Google's types
   are already fetched (field mask `places.types`) and already carried on
   the place record, so this reads a fact Ally looked up - it does not infer
   anything about a shop nobody fetched (constitution 1), and it stays a
   rule in code rather than a prompt (constitution 6).

   Run: node --test --experimental-strip-types tests/unit/why-by-fetched-type.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { whyRecommended } from "../../src/frontend/lib/rules.ts";

const why = (googleTypes: string[], matched: string[]) =>
  whyRecommended({ matched, interestTags: [], householdTags: [], googleTypes });

describe("the reason names what the place actually is", () => {
  test("the reported one: a shoe shop is about shoes, not clothes", () => {
    const out = why(["shoe_store"], ["clothing"]);
    assert.match(out ?? "", /shoes/i);
    assert.doesNotMatch(out ?? "", /clothes/i, "a shoe shop does not sell clothes");
  });

  test("and its category-mate still says clothes", () => {
    assert.match(why(["clothing_store"], ["clothing"]) ?? "", /clothes/i);
  });

  test("a testing lab is not somewhere you are seen", () => {
    const out = why(["medical_lab"], ["clinic"]);
    assert.match(out ?? "", /tests/i);
    assert.doesNotMatch(out ?? "", /be seen/i);
  });

  test("an ATM is not a branch", () => {
    assert.match(why(["atm"], ["bank"]) ?? "", /cash/i);
  });
});

describe("it never invents, and never overrides the person", () => {
  test("a type Ally has no line for falls through to its category", () => {
    /* supermarket has no per-type entry; `grocery` answers, as before. */
    assert.equal(why(["supermarket"], ["grocery"]), whyRecommended({
      matched: ["grocery"], interestTags: [], householdTags: [],
    }));
  });

  test("a caller that passes no types behaves exactly as it used to", () => {
    assert.equal(
      whyRecommended({ matched: ["clothing"], interestTags: [], householdTags: [] }),
      "somewhere to buy clothes and shoes",
      "the category phrase, still true of every member",
    );
  });

  test("what the person SAID still leads", () => {
    /* An interest match must beat the per-type line: the point of the
       reason is why it was shown to THIS person. */
    const out = whyRecommended({
      matched: ["gym"], interestTags: ["fitness"], householdTags: [], googleTypes: ["shoe_store"],
    });
    assert.match(out ?? "", /you work out/i);
  });

  test("the types handed over are the FETCHED ones, not a guess", () => {
    const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
    assert.match(STORE, /googleTypes: k\.result\.categories,/);
    const PLACES = readFileSync(
      new URL("../../src/frontend/lib/integrations/places.ts", import.meta.url), "utf8");
    assert.match(PLACES, /categories: Array\.isArray\(r\.types\) \? \(r\.types as string\[\]\) : \[\],/,
      "result.categories IS Google's own types for the place");
    assert.match(PLACES, /"places\.types"/, "and they are in the field mask, so they are fetched");
  });
});
