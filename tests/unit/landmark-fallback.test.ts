/* PM 2026-12-16: "No curation when user entered ISKON in landmark" - the
   landmark resolved to nothing and the screen curated nowhere. The keyed
   Google path declared notFound on ZERO_RESULTS / not-a-real-landmark
   without ever asking the keyless geocoder; now every failure path falls
   back to Nominatim, which also tries the query without the city. */
import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as areas from "../../src/frontend/lib/areas.ts";
import { areas as fixtureAreas } from "../../src/frontend/lib/seed.ts";
import { geocodingClient } from "../../src/frontend/lib/integrations/geocoding.ts";
import { setNominatimFetcherForTests } from "../../src/frontend/lib/nominatim.ts";

const GEO = readFileSync(
  join(import.meta.dirname, "..", "..", "src", "frontend", "lib", "integrations", "geocoding.ts"), "utf8");

beforeEach(() => {
  areas.resetAreasForTests("city-blr", fixtureAreas);
  areas.setAreaFetcherForTests(async () => []);
});

describe("a landmark that names no area is geocoded, not declared missing", () => {
  test("the keyless client resolves 'ISKON' via Nominatim to the nearest real area", async () => {
    await areas.getAreas();
    setNominatimFetcherForTests(async (q) =>
      q.toLowerCase().includes("iskcon") || q.toLowerCase().includes("iskon")
        ? { lat: 12.9352, lng: 77.6245, displayName: "ISKCON, Bengaluru" } /* near Koramangala */
        : null);
    const r = await geocodingClient().forwardToArea("ISKON", "Bengaluru");
    assert.ok(!r.notFound, "ISKON must be placed, not declared missing");
    assert.ok(r.areaId, "and resolve to an area of the city");
    assert.ok(areas.areaById(r.areaId!), "the resolved area is one Ally covers");
    setNominatimFetcherForTests(null);
  });

  test("the keyed Google path falls back to Nominatim on ZERO_RESULTS and non-landmark OK", () => {
    const live = /function live[\s\S]*?\n\};/.exec(GEO)![0];
    /* PM 2026-12-29: one step earlier now. Every fall-through goes to
       forwardByNameThenNominatim, which asks Places Text Search first and
       Nominatim second - the Geocoding API indexes ADDRESSES, so a POI
       name like "Flo Art Gallery" was never going to be in it, and the
       keyless geocoder does not have small businesses either. What this
       test guards, that none of these cases is declared missing without a
       second opinion, is unchanged and now has two. */
    assert.match(live, /status === "ZERO_RESULTS"\) return forwardByNameThenNominatim\(text, cityName\)/);
    assert.match(live, /!isRealLandmark\(body\)\) return forwardByNameThenNominatim\(text, cityName\)/);
    assert.match(live, /if \(!res\.ok\) return forwardByNameThenNominatim\(text, cityName\)/);
    assert.match(GEO, /return forwardViaNominatim\(text, cityName\);\s*\n\}/,
      "and Nominatim is still the last word when Places answers nothing");
    /* and Nominatim is asked with the city, then once more without it */
    assert.match(GEO, /\[text, cityName, "India"\][\s\S]{0,120}?\[text, "India"\]/);
  });
});
