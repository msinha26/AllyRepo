/* PM 2026-12-30: "Ensure that these feedback given by the user for an area
   is persisted in the database and hydrated. And when another user clicks
   the details of this curation item the section should display that {N}
   locals marked it as {safe or it is closed etc} IN ADDITION TO showing
   the below text ... If more than {50} feedback is received, do not show
   it."

   Three things were broken, and they are separate:

     1. The "Been here?" chips wrote to pick_feedback; the safety card read
        db().placeFlags, which NOTHING in the app has ever written. The two
        halves were never connected.
     2. pick_feedback.reason is a four-value enum, so "Felt safe" and
        "It's closed" both landed as 'other' - the database could not tell
        them apart. The verdict goes in the `note` column verbatim now.
     3. `went` was not in LEDGER_ACTIONS, so the rows were fetched on
        hydration and then dropped.

   Run: node --test --experimental-strip-types tests/unit/what-people-say.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { beenHereTally, BEEN_HERE_VERDICTS, PLACE_FLAGS_NOT_NEW_ANY_MORE } from "../../src/frontend/lib/rules.ts";
import { replayPickFeedback } from "../../src/frontend/lib/feedbackLedger.ts";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const PERSIST = read("src/frontend/lib/persist.ts");
const PAGE = read("src/frontend/app/(app)/picks/[placeId]/page.tsx");
const ACTIONS = read("src/frontend/app/(app)/picks/[placeId]/PickActions.tsx");
const STORE = read("src/frontend/lib/store.ts");

describe("the verdict survives the write", () => {
  test("it goes to `note`, because `reason` is an enum that cannot hold it", () => {
    const fn = PERSIST.slice(PERSIST.indexOf('await sbInsert("pick_feedback"'),
      PERSIST.indexOf("EVERY member's Been-here flag"));
    assert.match(fn, /\.\.\.\(reason \? \{ note: reason \} : \{\}\)/);
  });

  test("and comes back on hydration, preferred over the flattened enum", () => {
    assert.match(PERSIST, /select=action,reason,note,created_at,picks\(app_key,place_id,name\)/);
    assert.match(PERSIST, /reason: typeof r\.note === "string" && r\.note\.trim\(\) !== "" \? r\.note/);
  });
});

describe("a Been-here row is replayed, not dropped", () => {
  test("`went` comes back as the app's own word for it", () => {
    const out = replayPickFeedback(
      [{ pickId: "pk-1", placeId: "pl-1", name: "New Style", action: "went", reason: "Felt safe", at: "2026-12-30T10:00:00Z" }],
      { likedPickIds: [], likedSnapshots: [], feedback: [] },
    );
    assert.equal(out.feedback.length, 1, "the flag survived hydration");
    assert.equal(out.feedback[0].action, "been_there");
    assert.equal(out.feedback[0].reason, "Felt safe", "and it still says WHAT they said");
  });

  test("an in-process row is never duplicated by its own persisted copy", () => {
    const mine = { pickId: "pk-1", placeId: "pl-1", action: "been_there", reason: "Felt safe", at: "2026-12-30T10:00:00Z" };
    const out = replayPickFeedback(
      [{ pickId: "pk-1", placeId: "pl-1", name: "New Style", action: "went", reason: "Felt safe", at: "2026-12-30T10:00:00Z" }],
      { likedPickIds: [], likedSnapshots: [], feedback: [mine] },
    );
    assert.equal(out.feedback.length, 1);
  });
});

describe("the tally says what people said", () => {
  test("each chip in the chips' own order, singular and plural handled by the screen", () => {
    const t = beenHereTally(["Felt safe", "Felt safe", "It's closed"]);
    assert.deepEqual(t.lines, [
      { said: "felt safe here", count: 2 },
      { said: "said it is closed", count: 1 },
    ]);
    assert.equal(t.total, 3);
  });

  test("a verdict nobody gave is not a line reading zero", () => {
    const t = beenHereTally(["Felt safe"]);
    assert.equal(t.lines.length, 1);
  });

  test("typed text is counted but never quoted", () => {
    const t = beenHereTally(["Felt safe", "shutters down on Sundays"]);
    assert.equal(t.typed, 1);
    assert.equal(t.lines.length, 1, "it is not a verdict of its own");
    assert.ok(!JSON.stringify(t.lines).includes("Sunday"), "nobody else's words are put on the screen");
  });

  test("a legacy row whose verdict the old enum lost still counts as a visit", () => {
    const t = beenHereTally([null, null, "Felt safe"]);
    assert.equal(t.total, 3, "three people went");
    assert.equal(t.lines[0].count, 1, "but only one of them still says what they thought");
    assert.equal(t.typed, 0, "a lost verdict is not someone's note");
  });

  test("the chips on screen and the vocabulary are the same list", () => {
    const chips = ACTIONS.slice(ACTIONS.indexOf("const BEEN_HERE ="), ACTIONS.indexOf("];", ACTIONS.indexOf("const BEEN_HERE =")));
    for (const v of BEEN_HERE_VERDICTS) {
      assert.ok(chips.includes(v.label), `the chip "${v.label}" must exist, or its tally can never be shown`);
    }
  });
});

describe("it is counted across MEMBERS, which no other read here is", () => {
  test("the place read is not filtered by user", () => {
    const fn = PERSIST.slice(PERSIST.indexOf("export async function fetchPlaceFlags"),
      PERSIST.indexOf("}", PERSIST.indexOf("at: typeof r.created_at")) + 1);
    assert.match(fn, /picks!inner\(place_id\)/);
    assert.match(fn, /picks\.place_id=eq\./);
    assert.match(fn, /action=eq\.went/);
    assert.ok(!/user_id=eq\./.test(fn), "filtering by user is the one thing this read must not do");
  });

  test("it returns the verdict and the time, never who said it", () => {
    const fn = PERSIST.slice(PERSIST.indexOf("export async function fetchPlaceFlags"),
      PERSIST.indexOf("}", PERSIST.indexOf("at: typeof r.created_at")) + 1);
    assert.match(fn, /select=note,created_at,picks!inner\(place_id\)/);
    assert.ok(!/user_id/.test(fn.replace(/\/\*[\s\S]*?\*\//g, "")), "no member is identifiable from a tally");
  });

  test("a read failure costs the tally, never the screen", () => {
    const fn = STORE.slice(STORE.indexOf("export async function placeFlagTally"),
      STORE.indexOf("/** PM 2026-12-29: every pick id"));
    assert.match(fn, /try \{\s*\n\s*rows = await persist\.fetchPlaceFlags\(placeId\);\s*\n\s*\} catch \{/);
  });

  test("this lambda's own flag is in the tally before the mirror lands", () => {
    const fn = STORE.slice(STORE.indexOf("export async function placeFlagTally"),
      STORE.indexOf("/** PM 2026-12-29: every pick id"));
    assert.match(fn, /f\.action === "been_there" && f\.placeId === placeId/);
    assert.match(fn, /seen\.has\(`\$\{f\.reason \?\? ""\}@\$\{f\.at\}`\)/, "and only once");
  });
});

describe("the card", () => {
  test("is headed What people say - it no longer asks a question it will not answer", () => {
    assert.match(PAGE, /<strong className="h2">What people say<\/strong>/);
    /* The heading only - the commit comment above it names the old wording
       on purpose, and a grep across the whole file would read that as the
       heading still being there. */
    assert.ok(!/<strong className="h2">Is it safe\?<\/strong>/.test(PAGE));
  });

  test("the tally shows IN ADDITION to the flag, not instead of it", () => {
    const card = PAGE.slice(PAGE.indexOf("What people say"), PAGE.indexOf("Beside that, Google rates"));
    assert.ok(card.indexOf("tally.lines.map") < card.indexOf("{flag ? ("),
      "the tally is above, and the flag branch below it is untouched");
    assert.match(card, /\$\{flag\.percent\}% of the \$\{flag\.count\} verified members/);
  });

  test("past the threshold the new-place sentence goes", () => {
    const card = PAGE.slice(PAGE.indexOf("What people say"), PAGE.indexOf("Beside that, Google rates"));
    assert.match(card, /tally\.total > rules\.PLACE_FLAGS_NOT_NEW_ANY_MORE \?/);
    const kept = card.indexOf("Not enough verified members have flagged this place yet");
    assert.ok(kept > card.indexOf("PLACE_FLAGS_NOT_NEW_ANY_MORE"), "it is the ELSE branch");
  });

  test("the threshold is 50, counted on this place and not its area", () => {
    assert.equal(PLACE_FLAGS_NOT_NEW_ANY_MORE, 50);
    const RULES = read("src/frontend/lib/rules.ts");
    assert.match(RULES, /Counted on THIS PLACE, not its area/);
    assert.match(PAGE, /const tally = await placeFlagTally\(placeId\);/, "the place's own id, not an area's");
  });

  test("more than 50, so exactly 50 keeps the sentence", () => {
    const RULES = read("src/frontend/lib/rules.ts");
    assert.match(RULES, /MORE than this, so 51 retires the line and exactly 50 does not/);
  });
});

describe("the chips no longer promise what the screen does not do", () => {
  test("the caption says the flag is counted for everyone", () => {
    assert.match(ACTIONS, /it is counted on this place for everyone who looks it up/);
  });

  test("and that verification gates the percentage only", () => {
    assert.match(ACTIONS, /Only verified members&apos; flags count towards the safety percentage/);
    assert.ok(!/Only verified members&apos; flags count towards what others\s*\n?\s*see/.test(ACTIONS),
      "the old sentence became untrue the day everyone's flags were shown");
  });
});
