/* PM 2026-12-30, two reports with one cause.

     "UPS Dedaron Ki Dhani ... was the first item in the essential
      curation list. [bookmarked it, went to Bookmarks, came back] it is
      no longer visible in the essential curation list."
     "Acharya Farm Udaipur ... was displayed at the end of the horizontal
      scroll, whereas it was the first item in the horizontal scroll."

     "The curation item must retain its location on the curation screen
      when the user returns to the screen. It does not matter whether the
      item was bookmarked or not. They should neither vanish, they should
      neither change their location."

   The bookmark moved nothing. The RAIL WAS REBUILT - a cold lambda has no
   cached list - and a rebuild asks Places again, which answers in its own
   order and need not return the same set. A place that fell out of the
   fresh build then either VANISHED (Essentials, which has not absorbed
   bookmarks since 2026-12-29) or was APPENDED by withSavedPicks as a "You
   bookmarked this" card at the end (For You) - which is exactly the card
   in the screenshot.

   Run: node --test --experimental-strip-types tests/unit/curation-keeps-its-order.test.ts */

import assert from "node:assert/strict";
import { describe, test, beforeEach } from "node:test";
import * as store from "../../src/frontend/lib/store.ts";
import * as auth from "../../src/frontend/lib/auth.ts";

const pick = (placeId: string, name: string, rank: number) => ({
  id: `pk-${placeId}`, rank, name, placeId, eventId: null,
  distanceM: 100 + rank, travelTimeS: null, travelMode: null, travelTimeEstimated: false,
  reason: "Somewhere to check out", saved: false, unbacked: false, safetyFlag: null,
  categories: [], whyItFits: [], reviewSummary: null, startsAt: null,
  source: { name: "Places", date: "2026-12-30", confidence: "high", confidenceReason: "", openUrl: "" },
}) as never;

const names = (ps: readonly { name: string }[]) => ps.map((p) => p.name).join(", ");

beforeEach(() => {
  store.resetForTests?.();
  const r = auth.createAccount({ email: `ord-${Math.random().toString(36).slice(2, 8)}@example.in`, password: "ally-demo-password", via: "email" });
  auth.confirmAccount(r.token);
  store.setActingUser(r.account.userId);
});

describe("a rail that has never been shown is untouched", () => {
  test("the fresh build is the list", () => {
    const fresh = [pick("a", "Alpha", 0), pick("b", "Beta", 1)];
    assert.equal(names(store.inTheOrderItWasShown("r-x:none", fresh)), "Alpha, Beta");
  });

  test("and an empty rebuild is left alone - reviveIfEmpty owns that case", () => {
    assert.deepEqual(store.inTheOrderItWasShown("r-x:none", []), []);
  });
});

describe("what was shown keeps the position it was shown in", () => {
  test("a rebuild that reorders is put back", () => {
    const shown = [pick("ups", "UPS Dedaron", 0), pick("b", "Beta", 1), pick("c", "Gamma", 2)];
    store.rememberShownForTests("r-e:k", shown as never);
    /* Places answered in a different order this time. */
    const fresh = [pick("c", "Gamma", 0), pick("ups", "UPS Dedaron", 1), pick("b", "Beta", 2)];
    assert.equal(names(store.inTheOrderItWasShown("r-e:k", fresh)), "UPS Dedaron, Beta, Gamma");
  });

  test("ranks are renumbered to match the order on screen", () => {
    const shown = [pick("a", "Alpha", 0), pick("b", "Beta", 1)];
    store.rememberShownForTests("r-e:k", shown as never);
    const out = store.inTheOrderItWasShown("r-e:k", [pick("b", "Beta", 0), pick("a", "Alpha", 1)]);
    assert.deepEqual(out.map((p) => p.rank), [0, 1]);
    assert.equal(names(out), "Alpha, Beta");
  });

  test("something genuinely new goes after what was already there", () => {
    store.rememberShownForTests("r-e:k", [pick("a", "Alpha", 0)] as never);
    const out = store.inTheOrderItWasShown("r-e:k", [pick("new", "Newcomer", 0), pick("a", "Alpha", 1)]);
    assert.equal(names(out), "Alpha, Newcomer");
  });

  test("today's card is used, not yesterday's - distance and bookmark are current", () => {
    store.rememberShownForTests("r-e:k", [pick("a", "Alpha", 0)] as never);
    const today = { ...(pick("a", "Alpha", 0) as never as Record<string, unknown>), distanceM: 999 };
    const out = store.inTheOrderItWasShown("r-e:k", [today as never]);
    assert.equal(out[0].distanceM, 999);
  });
});

describe("a place the rebuild did not return does not vanish", () => {
  test("it stays, in the place it had", () => {
    const shown = [pick("ups", "UPS Dedaron", 0), pick("b", "Beta", 1), pick("c", "Gamma", 2)];
    store.rememberShownForTests("r-e:k", shown as never);
    /* Places simply did not mention UPS this time. */
    const out = store.inTheOrderItWasShown("r-e:k", [pick("b", "Beta", 0), pick("c", "Gamma", 1)]);
    assert.equal(names(out), "UPS Dedaron, Beta, Gamma", "first is still first");
  });

  test("including the first item of the rail, which is the reported case", () => {
    store.rememberShownForTests("r-e:k", [pick("ups", "UPS Dedaron", 0), pick("b", "Beta", 1)] as never);
    const out = store.inTheOrderItWasShown("r-e:k", [pick("b", "Beta", 0)]);
    assert.equal(out[0].name, "UPS Dedaron");
  });
});

describe("but a removal the PERSON made is honoured", () => {
  test("a crossed-out place stays gone", () => {
    store.rememberShownForTests("r-e:k", [pick("x", "Crossed", 0), pick("b", "Beta", 1)] as never);
    store.hidePlace("x");
    const out = store.inTheOrderItWasShown("r-e:k", [pick("b", "Beta", 0)]);
    assert.equal(names(out), "Beta");
  });

  test("and so does a not-for-me", () => {
    store.rememberShownForTests("r-e:k", [pick("d", "Disliked", 0), pick("b", "Beta", 1)] as never);
    store.recordFeedback("pk-d", "not_for_me", "too_far");
    const out = store.inTheOrderItWasShown("r-e:k", [pick("b", "Beta", 0)]);
    assert.equal(names(out), "Beta");
  });
});

describe("the rail is the one that applies it", () => {
  test("every home rail goes through it", async () => {
    const { readFileSync } = await import("node:fs");
    const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
    /* PM 2026-12-30, later the same day: the result is then given today's
       bookmark state, because `saved` is baked in at build time and a
       cached rail carries a stale one. */
    assert.match(STORE, /return withCurrentSavedState\(inTheOrderItWasShown\(id, fresh\)\);/);
    const rail = STORE.slice(STORE.indexOf("async function homeRail("));
    assert.match(rail.slice(0, 1800), /const fresh = await Promise\.race\(\[/);
  });
});
