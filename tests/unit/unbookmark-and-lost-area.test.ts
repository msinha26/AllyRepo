/* PM 2026-12-29, two bugs from one session.

   ONE. "User unbookmarked Vishal Boot House in the curation... when he went
   to the bookmark screen, Vishal Boot House was displayed."

   It had been bookmarked from an EARLIER curation, so its saved_picks row
   carried a different pick id - lists are rebuilt and ids renumbered. The
   unsave deleted by the pick id on the card in front of her, so
   yesterday's row survived, the place stayed on the Bookmarks screen, and
   hydration (which matched the same way) brought it back. A bookmark is on
   the PLACE; a pick id is only whichever card happened to carry it.

   TWO. "When the user came back on the home page, Vishal Boot House was no
   longer displayed. The curation item must never vanish."

   It was never in that curation. "Flo Art gallery" resolved to no area -
   the screenshot's own banner says so - and setSearchFromLandmark wrote
   that null straight over a perfectly good area. Home then rebuilt its
   rails for nowhere, the curation came back EMPTY, and the only cards left
   were the bookmarks withSavedPicks appends: every row in that screenshot
   reads "You bookmarked this". Un-bookmarking one removed the only reason
   it was on screen.

   Run: node --test --experimental-strip-types tests/unit/unbookmark-and-lost-area.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const ACTIONS = readFileSync(new URL("../../src/frontend/lib/actions.ts", import.meta.url), "utf8");
const PERSIST = readFileSync(new URL("../../src/frontend/lib/persist.ts", import.meta.url), "utf8");

describe("un-bookmarking removes the PLACE, not one card's pick id", () => {
  test("every pick id the place is bookmarked under is collected", () => {
    assert.match(STORE, /export function savedPickIdsForPlace\(pickId: string\): string\[\]/);
    assert.match(STORE, /for \(const s2 of db\(\)\.savedSnapshots\) if \(s2\.placeId === placeId\) ids\.add\(s2\.pickId\);/);
  });

  test("the database delete covers all of them", () => {
    assert.match(ACTIONS, /for \(const id of unsaveIds\) await deleteSavedPickRowStrict\(me\.id, id\);/);
    /* PM 2026-12-31: unsave also deletes every saved_picks row for the
       PLACE, so an older curation's row cannot keep it on the Bookmarks
       screen. */
    assert.match(ACTIONS, /if \(placeId\) await persist\.deleteSavedPickRowsByPlaceStrict\(me\.id, placeId\);/);
    assert.match(PERSIST, /export async function deleteSavedPickRowsByPlaceStrict\(/);
  });

  test("they are read BEFORE recordFeedback clears the snapshots", () => {
    const i = ACTIONS.indexOf("const unsaveIds = action === \"unsave\"");
    const j = ACTIONS.indexOf("store.recordFeedback(pickId, action, reason, postedPlaceIdEarly || null, postedNameEarly || null);");
    assert.ok(i !== -1 && j !== -1 && i < j, "afterwards there is nothing left to read");
  });

  test("memory drops every sibling id too", () => {
    assert.match(STORE, /db\(\)\.savedPickIds = db\(\)\.savedPickIds\.filter\(\(x\) => !ids\.has\(x\)\);/);
  });

  test("and hydration will not revive it - matched by place", () => {
    assert.match(STORE, /\|\| \(row\.placeId != null && f\.placeId === row\.placeId\)\)\);/,
      "an unsave on today's card must keep yesterday's row out");
  });
});

describe("the vanishing card was never curation", () => {
  test("an unplaceable landmark still curates NOWHERE - the 2026-12-20 decision stands", () => {
    /* Keeping the previous area would fix the symptom by answering a
       question nobody asked: curating an area while the screen says Ally
       could not find the place the person named. search-origin.test.ts
       pins that reasoning and it still holds. */
    assert.match(STORE, /me\.searchAreaId = areaId;/);
    assert.match(STORE, /me\.searchOrigin = t\.length > 0 \? "landmark" : null;/);
  });

  test("so with no area there is no rail, and the bookmarks are all that is left", () => {
    assert.match(STORE, /reason: savedPickNote\(s2\.placeId\)\?\.trim\(\) \|\| "You bookmarked this",/,
      "every row of the reported screenshot carried this reason");
  });

  test("an empty clear still never wipes a set area", () => {
    assert.match(STORE, /if \(t\.length === 0 && areaId === null && me\.searchAreaId\) \{/);
  });
});
