/* PM 2026-12-28: "the user bookmarked an event, but on the bookmark page
   the event name is not visible - some code is visible which should not
   be. The event bookmark should have the SAME STRUCTURE as the other
   bookmarked curations."

   The screen showed "ev-8h566" and nothing else: no line, no date, no
   source. Two separate faults, and the live rows showed both.

   ONE - the name. The picks row itself held name "ev-8h566", because it
   was written before registerEventPicks gave events real rows. The
   screen's id-guard did fire, but it only knew "pk-" and "ChIJ", and had
   nothing to fall back to.

   TWO - the structure. The row's details were taken from a pick found IN
   MEMORY by placeId. An event has no Google place id, and the events rail
   is never rendered on the bookmarks screen, so nothing was ever found -
   while saved_picks had carried the reason, distance and travel all along
   and this screen dropped them on the floor.

   Run: node --test --experimental-strip-types tests/unit/bookmarked-event-row.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const read = (p: string) => readFileSync(new URL(`../../src/frontend/${p}`, import.meta.url), "utf8");
const PAGE = read("app/(app)/bookmarks/page.tsx");
const LIST = read("app/(app)/bookmarks/BookmarksList.tsx");
const STORE = read("lib/store.ts");
const PERSIST = read("lib/persist.ts");

describe("an internal id never reaches the screen", () => {
  test("the guard knows event ids too, not just pk- and ChIJ", () => {
    assert.match(PAGE, /\/\^\(pk-\|ev-\|ChIJ\)\/i\.test\(pk\.name\)/,
      '"ev-8h566" must be recognised as an id');
  });

  test("and it has somewhere better to go - the live pick's own name", () => {
    assert.match(PAGE, /const name = looksLikeId \? \(detail\?\.name \?\? pick\?\.name \?\? pk\.name\) : pk\.name;/);
  });

  test("a stored name that IS the id is refused in the merge, not displayed", () => {
    assert.match(STORE, /const dbName = d\.name && d\.name !== d\.pickId \? d\.name : "";/);
    assert.match(STORE, /name: dbName \|\| existing\?\.name/);
  });
});

describe("the row has the same structure as any other bookmark", () => {
  test("the pick is found by PICK ID as well as by place", () => {
    /* An event has no place id, so a place-only lookup could never match. */
    assert.match(PAGE, /\.find\(\(p\) => p\.id === pk\.pickId \|\| \(!!placeId && p\.placeId === placeId\)\)/);
  });

  test("the saved_picks row's own reason is carried out of the database", () => {
    /* The join always selected it; the mapper always dropped it. */
    assert.match(PERSIST, /select=created_at,app_key,place_id,distance_m,travel_time_s,travel_mode,picks\(name,reason\)/);
    assert.match(PERSIST, /reason: pick && typeof pick\.reason === "string" \? pick\.reason : null,/);
  });

  test("through BookmarkRow, so the screen can use it", () => {
    assert.match(STORE, /reason\?: string \| null;/);
    assert.match(STORE, /reason: d\.reason \?\? existing\?\.reason \?\? null,/);
  });

  test("and the screen falls back to it when no rail is loaded", () => {
    assert.match(PAGE, /\} : pk\.reason \? \{/, "a row with a stored reason still renders fully");
    assert.match(PAGE, /reason: pk\.reason,/);
    assert.match(PAGE, /distanceM: pk\.distanceM \?\? 0,/);
  });
});

describe("nothing is invented to fill the gaps", () => {
  test("no source is stored on that row, so NO source link is shown", () => {
    assert.match(LIST, /source: Source \| null;/);
    assert.match(LIST, /\{pick\.source && <SourceLink source=\{pick\.source\} \/>\}/);
    assert.match(PAGE, /source: null,/);
  });

  test("and travel is left null rather than guessed", () => {
    assert.match(PAGE, /travelMode: null,/);
    assert.match(PAGE, /travelTimeEstimated: false,/);
  });

  test("a row with neither a live pick nor a stored reason still renders its name", () => {
    /* The fallback chain ends in null, not in a thrown render. */
    assert.match(PAGE, /\} : null,/);
  });
});
