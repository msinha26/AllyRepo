/* PM 2026-12-29: "Remove the underscores in the display to the user in the
   bookmark screen... underscore, point, underscore, off, underscore,
   interest is not a user-friendly way to show anything to the user."

   The screen printed Google's raw type keys: "shoe_store · point_of_interest",
   "indian_restaurant · restaurant", "doctor · point_of_interest".

   Run: node --test --experimental-strip-types tests/unit/bookmark-type-labels.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { placeTypeLabels } from "../../src/frontend/lib/format.ts";

describe("a person reads words, not keys", () => {
  test("no underscore survives, whatever the type", () => {
    for (const t of ["shoe_store", "indian_restaurant", "medical_lab", "veterinary_care",
                     "shopping_mall", "primary_school", "meal_takeaway", "hair_salon"]) {
      for (const label of placeTypeLabels([t])) {
        assert.doesNotMatch(label, /_/, `${t} kept an underscore`);
      }
    }
  });

  test("the reported ones read properly", () => {
    assert.deepEqual(placeTypeLabels(["shoe_store", "point_of_interest"]), ["Shoe shop"]);
    assert.deepEqual(placeTypeLabels(["doctor", "point_of_interest"]), ["Doctor"]);
    assert.deepEqual(placeTypeLabels(["shoe_store", "store"]), ["Shoe shop"]);
    assert.deepEqual(placeTypeLabels(["indian_restaurant", "restaurant"]), ["Indian restaurant"]);
  });
});

describe("it drops only what says nothing", () => {
  test("Google's structural types never show", () => {
    assert.deepEqual(placeTypeLabels(["point_of_interest", "establishment"]), []);
  });

  test("a parent is dropped only when ITS OWN child is present", () => {
    /* Structural, not a blacklist: "store" goes beside "shoe_store"... */
    assert.deepEqual(placeTypeLabels(["store", "shoe_store"]), ["Shoe shop"]);
    /* ...and stays when it is all there is. */
    assert.deepEqual(placeTypeLabels(["store"]), ["Store"]);
    /* An unrelated pair keeps both. */
    assert.deepEqual(placeTypeLabels(["bank", "atm"]), ["Bank", "ATM"]);
  });

  test("nothing is renamed into something it is not", () => {
    /* A type with no entry keeps its own words - it is never mapped to a
       different kind of place. */
    assert.deepEqual(placeTypeLabels(["yoga_studio"]), ["Yoga studio"]);
  });

  test("duplicates collapse and the list is capped", () => {
    assert.deepEqual(placeTypeLabels(["bank", "atm", "finance", "insurance_agency"], 2),
      ["Bank", "ATM"]);
  });

  test("an empty or noise-only list renders nothing at all", () => {
    assert.deepEqual(placeTypeLabels([]), []);
    const LIST = readFileSync(
      new URL("../../src/frontend/app/(app)/bookmarks/BookmarksList.tsx", import.meta.url), "utf8");
    assert.match(LIST, /placeTypeLabels\(item\.categories\)\.length > 0 &&/,
      "no labels must mean no separator left dangling");
    assert.doesNotMatch(LIST, /item\.categories\.slice\(0, 2\)\.join/,
      "the raw keys must not be printed any more");
  });
});
