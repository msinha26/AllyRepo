/* PM 2026-12-29: "why couldn't Ally place 'Flo Art Gallery' when Google
   can?"

   Because Ally was asking the wrong Google. forwardToArea calls the
   GEOCODING API, which indexes ADDRESSES - street addresses, localities,
   premises. It does not index business names. Google Maps finds the
   gallery because Maps searches the PLACES index: a different product
   with a different corpus.

   So the landmarks a newcomer actually types - a gallery, a shop, a cafe,
   a gym, the things you can see from the road - came back ZERO_RESULTS,
   fell through to Nominatim, and a small private gallery is not in
   OpenStreetMap either. The person was told their landmark does not
   exist, when the only thing that did not exist was an ADDRESS by that
   name. Everything downstream followed from that: no area, no rail, and a
   Home page padded with bookmarks.

   Run: node --test --experimental-strip-types tests/unit/landmark-by-name.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const GEO = readFileSync(
  new URL("../../src/frontend/lib/integrations/geocoding.ts", import.meta.url), "utf8");
const PLACES = readFileSync(
  new URL("../../src/frontend/lib/integrations/places.ts", import.meta.url), "utf8");

describe("a landmark is looked up in the index that knows names", () => {
  test("Places Text Search is called", () => {
    assert.match(GEO, /https:\/\/places\.googleapis\.com\/v1\/places:searchText/);
    assert.match(GEO, /textQuery: \[text, cityName, "India"\]\.filter\(Boolean\)\.join\(", "\)/);
    assert.match(GEO, /regionCode: "IN"/);
    /* PM 2026-12-29: pageSize, NOT maxResultCount. The first version
       copied the field name from places:searchNearby, where it is right -
       Text Search takes pageSize, and a v1 API rejects an unknown field
       outright, so every call 400'd and "Dr. Kurien's Museum" stayed
       unplaceable after the fix had supposedly shipped. */
    assert.match(GEO, /pageSize: 1,/);
    /* Comments stripped: the note above the fix names the wrong field in
       order to explain it, and a grep that reads prose is how a
       verification lies to you. */
    const code = GEO.replace(/\/\*[\s\S]*?\*\//g, "");
    const call = code.slice(code.indexOf("places:searchText"), code.indexOf("places:searchText") + 600);
    assert.doesNotMatch(call, /maxResultCount/, "that field belongs to searchNearby");
  });

  test("on the same key the curation search already uses", () => {
    assert.match(GEO, /process\.env\.GOOGLE_MAPS_SERVER_KEY/);
    assert.match(PLACES, /process\.env\.GOOGLE_MAPS_SERVER_KEY/);
  });

  test("it asks for the LOCATION only - the name stays the person's words", () => {
    assert.match(GEO, /"X-Goog-FieldMask": "places\.location"/);
  });

  test("and it is tried BEFORE the keyless fallback, never after", () => {
    const fn = GEO.slice(GEO.indexOf("async function forwardByNameThenNominatim"));
    const places = fn.indexOf("forwardViaPlacesText");
    const nominatim = fn.indexOf("return forwardViaNominatim");
    assert.ok(places !== -1 && nominatim !== -1 && places < nominatim,
      "Places is the index Google Maps itself used to find the thing");
  });

  test("every geocoding fall-through goes through it", () => {
    const fn = GEO.slice(GEO.indexOf("    async forwardToArea(text, cityName) {"),
                         GEO.indexOf("      /* THE POINT DECIDES THE AREA, NOT THE LABEL."));
    assert.equal((fn.match(/return forwardByNameThenNominatim\(text, cityName\);/g) ?? []).length, 5,
      "not ok, threw, ZERO_RESULTS, not OK, and a city-level fallback");
    assert.doesNotMatch(fn, /return forwardViaNominatim\(text, cityName\);/,
      "none may skip straight to the keyless geocoder");
  });
});

describe("it cannot make a screen worse than it found it", () => {
  test("no key, a refusal or a throw all answer null and fall through", () => {
    const fn = GEO.slice(GEO.indexOf("async function forwardViaPlacesText"),
                         GEO.indexOf("async function forwardByNameThenNominatim"));
    assert.match(fn, /if \(!key\) return null;/);
    assert.match(fn, /if \(!res\.ok\) \{/);
    assert.match(fn, /console\.error\(\s*\n?\s*`places:searchText \$\{res\.status\}/,
      "a request that never worked must not look like a place Google does not know");
    assert.match(fn, /\} catch \{[\s\S]*?return null;/);
  });

  test("a point outside every area Ally covers is not an answer", () => {
    assert.match(GEO, /if \(!byPoint\.outsideCity && byPoint\.areaId\) \{/);
  });

  test("the point decides the area, as it does on the geocoding path", () => {
    assert.match(GEO, /THE POINT DECIDES THE AREA, NOT THE LABEL/,
      "the existing rule, unchanged");
  });
});
