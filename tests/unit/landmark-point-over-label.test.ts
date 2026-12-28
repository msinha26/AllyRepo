/* PM 2026-12-28, with the screen in front of her: "Tower Bazar" typed, the
   caption reading "Near Tower Bazar", and the rail heading "near Vallabh
   Vidyanagar" - a different suburb about 3 km away.

   Her trace was right, and the code agreed on every point:

     forwardToArea called matchAreaName(body) FIRST. That walks every
     address component of every result and returns the first name Ally also
     knows. Google orders components most-specific-first, and on that side
     of Anand the sublocality component reads "Vallabh Vidyanagar" - so the
     LABEL decided the area, and geometry.location was kept only as the
     transient search origin.

   A component is Google's DESCRIPTION of an address. geometry.location is
   where the place actually IS. When they disagree the point is the fact,
   and curation runs on facts (constitution 1).

   Run: node --test --experimental-strip-types tests/unit/landmark-point-over-label.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const SRC = readFileSync(
  new URL("../../src/frontend/lib/integrations/geocoding.ts", import.meta.url), "utf8");
/* The live (keyed) client's forwardToArea - the path a Google key takes. */
const FWD = SRC.slice(SRC.indexOf("async forwardToArea(text, cityName)"));
const BODY = FWD.slice(0, FWD.indexOf("\n    },"));

describe("the point decides, the label does not", () => {
  test("geometry.location is read BEFORE the address components", () => {
    assert.ok(BODY.indexOf("const point = pointOf(body)") < BODY.indexOf("matchAreaName(body)"),
      "the label must not get first refusal any more");
  });

  test("a resolvable point returns immediately, without consulting the label", () => {
    assert.match(BODY, /const byPoint = resolve\(point\);/);
    assert.match(BODY, /if \(!byPoint\.outsideCity && byPoint\.areaId\) \{/);
  });

  test("the label still answers when there is NO point", () => {
    /* It is a fallback, not a deletion: an address Google can name but not
       place is still better resolved by name than refused. */
    assert.match(BODY, /\/\* No usable point: Google's named area, when Ally covers it\. \*\//);
    assert.match(BODY, /const a = name \? areas\.areaByName\(name\) : undefined;/);
  });

  test("and when the point lands outside the city", () => {
    /* resolve() reports outsideCity when nothing is within CITY_RADIUS_M.
       Naming somewhere Ally covers beats naming nowhere. */
    assert.match(BODY, /Google's label is the better answer then/);
  });
});

describe("what this does NOT claim to fix", () => {
  test("resolution is still nearest-centroid, and the comment says so", () => {
    /* An Area carries a centroid and no boundary, so a point near a border
       can still land in the neighbour. Honest about the limit rather than
       implying containment. */
    assert.match(BODY, /nearest-centroid/);
    assert.match(BODY, /a centroid and no\s*\n\s*\* boundary/);
  });

  test("the Area type genuinely has no boundary to test against", () => {
    const TYPES = readFileSync(
      new URL("../../src/frontend/lib/types.ts", import.meta.url), "utf8");
    const area = TYPES.slice(TYPES.indexOf("export interface Area {"));
    const decl = area.slice(0, area.indexOf("\n}"));
    assert.match(decl, /centroid: \{ lat: number; lng: number \}/);
    assert.ok(!/polygon|bbox|boundary/i.test(decl),
      "if this ever gains a boundary, areaForPosition should use containment");
  });
});

describe("the landmark is still only a caption", () => {
  test("the point is returned as the search origin, as before", () => {
    assert.match(BODY, /notFound: false, outsideCity: false, point,/);
  });
});
