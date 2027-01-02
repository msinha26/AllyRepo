/* PM 2026-12-30: "Evaluate why event which is happening in Hyderabad is
   shown while the area which is the settle-in area is Udaipur ... let me
   know why someone who settled in or is planning to settle in Udaipur is
   shown an event which is happening in Hyderabad."

   Two faults, and the second is the one that matters.

   1. The query asked for "events in {areaName} this week" - a
      NEIGHBOURHOOD name. A search engine cannot place "Aala Ki Dhani", so
      it answered nationally.
   2. The event's location was parsed out of the page's schema.org JSON-LD,
      PRINTED ON THE CARD ("Happening at Hyderabad, India") and never
      compared with where the person is - under a rail headed "Coming up
      near you".

   Anchoring the query to the city makes the right events likelier; it
   cannot make a wrong one impossible, because a search engine answers
   what it likes. The check is what can.

   Run: node --test --experimental-strip-types tests/unit/an-event-is-where-you-are.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { isWhereTheyAre } from "../../src/frontend/lib/integrations/events.ts";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const EVENTS = read("src/frontend/lib/integrations/events.ts");
const STORE = read("src/frontend/lib/store.ts");

describe("an event somewhere else is not shown", () => {
  test("the reported one", () => {
    assert.equal(isWhereTheyAre("Hyderabad, India", "Udaipur", "Aala Ki Dhani"), false);
  });

  test("whatever case or state it is written in", () => {
    assert.equal(isWhereTheyAre("HYDERABAD, Telangana", "Udaipur"), false);
    assert.equal(isWhereTheyAre("Mumbai", "Udaipur"), false);
    assert.equal(isWhereTheyAre("New Delhi, DL", "Udaipur"), false);
  });

  test("and a city whose name merely CONTAINS theirs does not pass", () => {
    assert.equal(isWhereTheyAre("Anandpur Sahib, Punjab", "Anand"), false,
      "whole words only, or Anand matches Anandpur");
  });
});

describe("an event where they actually are is kept", () => {
  test("named by the city", () => {
    assert.equal(isWhereTheyAre("Udaipur, Rajasthan", "Udaipur", "Aala Ki Dhani"), true);
    assert.equal(isWhereTheyAre("Hotel Lakend, Udaipur", "Udaipur"), true);
  });

  test("or by the area, which is inside it", () => {
    assert.equal(isWhereTheyAre("Aala Ki Dhani Grounds", "Udaipur", "Aala Ki Dhani"), true);
  });

  test("accents and punctuation do not decide it", () => {
    assert.equal(isWhereTheyAre("Udaipur · Rajasthan", "Udaipur"), true);
  });

  test("PM 2027-01-01: a venue named with its locality passes the city check", () => {
    /* the shape eventsFromPage now composes: name, addressLocality, region */
    assert.equal(isWhereTheyAre("Lalbagh Botanical Garden, Bengaluru, Karnataka", "Bengaluru", "Lalbagh"), true);
    assert.equal(isWhereTheyAre("Lalbagh Botanical Garden, Bengaluru", "Bengaluru"), true);
  });

  test("with no city to check against, nothing is dropped", () => {
    /* The stub's path and the tests'. A missing city is not evidence the
       event is far away. */
    assert.equal(isWhereTheyAre("Anywhere at all", ""), true);
    assert.equal(isWhereTheyAre("Anywhere at all", undefined), true);
  });
});

describe("the query names a place a search engine can find", () => {
  test("the city anchors it; the landmark or area still narrows it", () => {
    assert.match(EVENTS, /const where = \[args\.landmark\?\.trim\(\) \|\| args\.areaName, args\.cityName\]/);
    assert.match(EVENTS, /const q = `events in \$\{where\} this month/);
    assert.match(EVENTS, /freshness=pm/, "recency matches the 30-day window");
  });

  test("and the same name twice is not searched twice", () => {
    assert.match(EVENTS, /\.filter\(\(x, i, all\) => all\.indexOf\(x\) === i\)/);
  });

  test("the old area-only query is gone", () => {
    const code = EVENTS.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/events in \$\{args\.areaName\} this week/.test(code));
    assert.ok(!/freshness=pw/.test(code), "past-week freshness would hide 8-30 day events");
  });
});

describe("the check runs on the live results", () => {
  test("every event is filtered by it - on the landmark word when set, else the area", () => {
    assert.match(EVENTS, /isWhereTheyAre\(e\.placeName, args\.cityName, args\.landmark\?\.trim\(\) \|\| args\.areaName\)/);
  });

  test("PM 2027-01-02: a landmark is passed separately, never merged into areaName", () => {
    const STORE = read("src/frontend/lib/store.ts");
    assert.match(STORE, /landmark: me\.searchOrigin === "landmark" && me\.searchLandmark \? me\.searchLandmark : undefined/);
    assert.match(STORE, /areaName: area\?\.name \?\? ""/);
  });

  test("after the date window, so both have to pass", () => {
    const i = EVENTS.indexOf("withinWindow(e.startsAt, args.lookaheadDays)");
    const j = EVENTS.indexOf("isWhereTheyAre(e.placeName");
    assert.ok(i !== -1 && j !== -1 && i < j);
  });
});

describe("every caller hands over the city", () => {
  test("all three of them", () => {
    assert.equal((STORE.match(/cityName: myCityNameOf\(actingUserId\(\)\)/g) ?? []).length, 3);
  });

  test("and none calls the search without it", () => {
    const calls = [...STORE.matchAll(/eventsClient\(\)\.search\(\{[\s\S]*?\}\)/g)].map((m) => m[0]);
    assert.ok(calls.length >= 3, `found ${calls.length} calls`);
    for (const c of calls) {
      assert.match(c, /cityName:/, `a search without the city: ${c.slice(0, 70)}`);
    }
  });

  test("the contract says why the city is there", () => {
    const types = read("src/frontend/lib/integrations/types.ts");
    assert.match(types, /cityName\?: string;/);
    assert.match(types, /a Hyderabad New Year party was shown to/);
  });
});
