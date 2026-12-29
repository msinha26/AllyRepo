/* PM 2026-12-29, two bookmark reports with one shape between them.

   ONE. "User bookmarked an event. When user went to the bookmark page,
   some weird ID was displayed and not the name of the event" - and 0 m
   for a distance. An EVENT pick exists only inside the pseudo-request
   registerEventPicks builds WHILE A RAIL RENDERS. The bookmark POST can
   land on another instance, where that was never built, so the server's
   lookup found nothing and wrote the pick id as the name with the generic
   fallback reason. "ev-13pmxig", "close to you", "0 m" - all three are
   that one miss.

   TWO. "User had bookmarked Hummingbird Hotel and Banquet... when the
   user came on the home page, the bookmark icon was no longer selected."
   The card's saved flag was isSavedPick(pickId), whose place-level
   fallback reaches the place THROUGH pickRow(pickId) - and that runs
   while the pick is being built, so the row is not in db().requests yet,
   pickRow answers undefined, and it returns false before the place is
   ever consulted. The comment above it had claimed "place-keyed" since
   2026-12-15.

   Run: node --test --experimental-strip-types tests/unit/bookmarked-event-and-icon.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const ACTIONS = readFileSync(new URL("../../src/frontend/lib/actions.ts", import.meta.url), "utf8");
const TRUST = readFileSync(new URL("../../src/frontend/components/Trust.tsx", import.meta.url), "utf8");

describe("the card knows it is bookmarked without a lookup that cannot work yet", () => {
  test("a rail pick asks about the PLACE it has in hand", () => {
    assert.match(STORE, /saved: isSavedPlace\(k\.result\.id\) \|\| isSavedPick\(`pk-\$\{req\.id\}-\$\{i\}`\),/);
  });

  test("and so does an event, whose key is its place id", () => {
    assert.match(STORE, /saved: isSavedPlace\(eventKey\(e\)\) \|\| isSavedPick\(eventKey\(e\)\),/);
  });

  test("isSavedPick is kept as the second half, for rows saved before placeId was carried", () => {
    assert.match(STORE, /export function isSavedPick\(pickId: string\): boolean \{/);
    assert.match(STORE, /export function isSavedPlace\(placeId: string\): boolean \{/);
  });

  test("the reason isSavedPick alone could not answer is still true", () => {
    /* If this ever stops going through pickRow, the fix above can be
       simplified - and this test is where that gets noticed. */
    const fn = STORE.slice(STORE.indexOf("export function isSavedPick(pickId: string): boolean {"));
    assert.match(fn.slice(0, 400), /const pk = pickRow\(pickId\);/);
    assert.match(fn.slice(0, 400), /if \(!pk \|\| pk\.placeId == null\) return false;/);
  });
});

describe("a bookmark write never depends on the rail being in memory", () => {
  test("the card posts its own facts", () => {
    for (const f of ["pickName", "pickPlaceId", "pickReason", "pickDistanceM"]) {
      assert.match(TRUST, new RegExp(`name="${f}"`), `${f} must travel with the press`);
    }
  });

  test("the button is given them by the card that already holds them", () => {
    assert.match(TRUST, /name=\{name\} placeId=\{placeId\} reason=\{reason\} distanceM=\{distanceM\}/);
  });

  test("the server prefers the pick it found, and falls back to them", () => {
    assert.match(ACTIONS, /const rowName = pk\?\.name \?\? \(postedName \|\| ""\);/);
    assert.match(ACTIONS, /const rowReason = pk\?\.reason \?\? \(postedReason \|\| ""\);/);
    assert.match(ACTIONS, /pk\?\.placeId \?\? \(postedPlaceId \|\| null\)/);
    assert.match(ACTIONS, /pk\?\.distanceM \?\? \(Number\.isFinite\(postedDistance\) \? postedDistance : null\)/);
  });

  test("and it never writes a parent row with no name at all", () => {
    assert.match(ACTIONS, /pk \|\| rowName\s*\n?\s*\? \{ requestId: owning\?\.id \?\? "", rank: pk\?\.rank \?\? 0, name: rowName, reason: rowReason \}\s*\n?\s*: null,/);
  });
});
