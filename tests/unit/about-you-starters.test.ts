/* PM 2026-12-13 on the Tell Me About Yourself starters: "the pins that we
   are showing, like weekends, weekdays, maybe we can phrase it better and
   show on what do you do on weekdays ... It could be on weekends I like
   to, on weekdays I normally ... We can start the sentence and let the
   user provide answer to that" - then their own list of the exact
   wording, with the city and the app name written into it.

   The defect was not the count, it was two styles in one row. Eight
   starters were speakable sentences ("Weekdays, I usually "); eight were
   label-colon-fragment ("Food: I love ", "Single or married: I'm "),
   which nobody says out loud - and this is the screen people SPEAK at. */

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ABOUT_YOU_CHIPS, aboutYouChipsInOrder, aboutYouSeed, seedOf, IS_NEW_YES, IS_NEW_NO } from "../../src/frontend/lib/onboarding.ts";

const WITH_CITY = { city: "Kohima" } as never;

describe("every starter is a sentence a person could finish out loud", () => {
  test("none is a label with a colon stuck in front of a fragment", () => {
    const offenders = ABOUT_YOU_CHIPS
      .filter((c) => /^[A-Z][^:]{0,24}:/.test(seedOf(c, WITH_CITY)))
      .map((c) => `${c.key}: "${seedOf(c, WITH_CITY)}"`);
    assert.deepEqual(offenders, [],
      "a starter like \"Food: I love \" cannot be spoken, and this screen is spoken at");
  });

  test("each one ends ready to be continued", () => {
    for (const c of ABOUT_YOU_CHIPS)
      assert.ok(seedOf(c, WITH_CITY).endsWith(" "), `${c.key} must leave room for the answer`);
  });

  test("the exact wording the PM gave", () => {
    const seed = (k: string) => seedOf(ABOUT_YOU_CHIPS.find((c) => c.key === k)!, WITH_CITY);
    assert.equal(seed("weekdays"), "On weekdays I normally ");
    assert.equal(seed("weekends"), "On weekends I like to ");
    assert.equal(seed("food_veg"), "When it comes to food, I love ");
    assert.equal(seed("meeting_people"), "Personality-wise, I am ");
  });

  test("a bracketed hint says what answers are expected, where the sentence alone would not", () => {
    /* PM 2027-01-01: hints stay where the sentence alone would not say what
       to answer (languages, housing, who's coming). The occupation,
       relationship and meeting starters now name their options in plain
       words instead of a bracket. */
    for (const key of ["languages", "housing", "moved_with"])
      assert.match(seedOf(ABOUT_YOU_CHIPS.find((c) => c.key === key)!, WITH_CITY), /\(/,
        `${key} needs its hint - the sentence alone does not say what to answer`);
    assert.match(seedOf(ABOUT_YOU_CHIPS.find((c) => c.key === "occupation")!, WITH_CITY),
      /I am a professional, student, homemaker, entrepreneur, artist, social service etc /i,
      "the occupation starter names the ways a person works, incl. entrepreneur/artist/social service");
    assert.match(seedOf(ABOUT_YOU_CHIPS.find((c) => c.key === "open_to_meet")!, WITH_CITY),
      /I'd be happy to meet locals for company, activities such as coffee, shopping etc/i);
    assert.match(seedOf(ABOUT_YOU_CHIPS.find((c) => c.key === "marital_status")!, WITH_CITY),
      /I'm single, in a relationship, engaged or married /i);
  });
});

describe("the live values, and the order they are offered in", () => {
  test("the city is the person's own, and the app is named", () => {
    assert.equal(aboutYouSeed("I moved or will move to {city} because ", WITH_CITY),
      "I moved or will move to Kohima because ");
    assert.equal(aboutYouSeed("What I'm hoping for from {app} is ", WITH_CITY),
      "What I'm hoping for from Ally is ");
  });

  test("no brace ever reaches the screen, even before a city is known", () => {
    for (const c of ABOUT_YOU_CHIPS) {
      assert.ok(!/[{}]/.test(aboutYouSeed(seedOf(c, WITH_CITY), WITH_CITY)), `${c.key} leaked a placeholder`);
      assert.ok(!/[{}]/.test(aboutYouSeed(seedOf(c, {} as never), {} as never)), `${c.key} leaked with no city`);
    }
    assert.equal(aboutYouSeed("I live in {city} ", {} as never), "I live in the city ");
  });

  test("the native-place STARTER is gone; what they miss about home stays", () => {
    /* PM 2026-12-20: "move What is your native place? ahead of Tell Me
       About Yourself and remove its starter from that round." Asking it
       in both places made a person answer it twice, and the free text
       then had to be matched back to a state and a city the question's
       own two dropdowns get right first time.

       native_place_likes survives: it is about HOME, not about which
       place home is, and nothing preselects from it. */
    const keys = aboutYouChipsInOrder().map((c) => c.key);
    assert.ok(!keys.includes("native_place"), "it is a wired question now, asked earlier");
    assert.ok(keys.includes("native_place_likes"), "what they miss about home is still asked here");
  });

  test("it names their NATIVE city and the city they moved FROM (PM 2026-12-21)", () => {
    /* The generic "my native place" went on 2026-12-20, when the native
       place became a wired question asked BEFORE this round and so could
       be named here at last.

       The OTHER half went back and forth and settled on 2026-12-21:
       "{native city} and {city I MOVED from or will MOVE from}". Naming
       the settle-in city asked most people on this screen what they like
       about somewhere they have not lived - the round before this one
       asks whether they have even moved. The full case is in
       tests/unit/native-place-likes-seed.test.ts. */
    const seed = seedOf(ABOUT_YOU_CHIPS.find((c) => c.key === "native_place_likes")!, WITH_CITY);
    assert.equal(
      aboutYouSeed(seed, {
        native_place: "Kollam, Kerala", city: "Gurugram",
        moved_from: "Kavaratti, Lakshadweep",
      } as never),
      "What I like most about Kollam and Kavaratti is ");
    assert.ok(!seed.includes("my native place"), "the native half is templated now");
  });

  test("and reads as English when neither is known", () => {
    const seed = seedOf(ABOUT_YOU_CHIPS.find((c) => c.key === "native_place_likes")!, WITH_CITY);
    assert.equal(aboutYouSeed(seed, {} as never),
      "What I like most about my native place and where I moved from is ");
  });

  test("a newcomer who has not arrived gets sixteen sentences", () => {
    const her = { city: "Mamit", moved_from: "Kavaratti, Lakshadweep",
      is_new: "Yes, I'm new here", arrived_on: "Not arrived yet" } as never;
    const mine = aboutYouChipsInOrder().filter((c) => !c.onlyWhen || c.onlyWhen(her));
    /* 18 -> 17 on 2026-12-13: the gender starter was removed (PM:
       "Remove gender question from 'tell me about yourself'") after the
       native-place follow-up had taken it to eighteen.
       17 -> 16 on 2026-12-20: the native-place starter went too, the
       question being asked before this round now. */
    assert.equal(mine.length, 16, "eighteen, less gender and the native place");
    assert.equal(mine[2]!.key, "native_place_likes", "and what they miss is now the third");
  });

  test("the order tells the PM's story: the move, then them, then their days", () => {
    const keys = aboutYouChipsInOrder().map((c) => c.key);
    assert.equal(keys[0], "moved_reason", "the move comes first");
    assert.ok(keys.indexOf("native_place") < keys.indexOf("weekdays"), "who before days");
    assert.ok(keys.indexOf("weekends") < keys.indexOf("food_veg"), "days before tastes");
    assert.ok(keys.indexOf("hopes") > keys.indexOf("absolute_nos"), "what they want, near the end");
  });

  test("ordering never drops a starter, including one nobody listed", () => {
    assert.equal(aboutYouChipsInOrder().length, ABOUT_YOU_CHIPS.length);
    assert.deepEqual(
      [...aboutYouChipsInOrder().map((c) => c.key)].sort(),
      [...ABOUT_YOU_CHIPS.map((c) => c.key)].sort(),
      "a chip missing from the order list must still reach the screen");
  });

  test("no two starters ask the same thing (the standing no-duplication rule)", () => {
    const keys = ABOUT_YOU_CHIPS.map((c) => c.key);
    assert.equal(new Set(keys).size, keys.length);
    const seeds = ABOUT_YOU_CHIPS.map((c) => seedOf(c, WITH_CITY).toLowerCase());
    assert.equal(new Set(seeds).size, seeds.length, "two chips with one wording is one chip too many");
  });
});

describe("the moved_reason starter follows whether they are new", () => {
  const chip = ABOUT_YOU_CHIPS.find((c) => c.key === "moved_reason")!;
  test("a newcomer gets the or-will-move wording", () => {
    assert.equal(seedOf(chip, { city: "Kohima", is_new: IS_NEW_YES } as never),
      "I moved or will move to {city} because ");
  });
  test("someone already living there gets the plain past wording", () => {
    assert.equal(seedOf(chip, { city: "Kohima", is_new: IS_NEW_NO } as never),
      "I moved to {city} because ");
  });
});
