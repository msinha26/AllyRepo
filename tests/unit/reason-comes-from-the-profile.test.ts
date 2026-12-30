/* PM 2026-12-30: asked "is it suitable for me?" about an evening walk by
   the Mahi River, Ally answered

     "Yes - you said you like peaceful evening walks and bird watching..."

   Those words were in ALLY'S OWN PREVIOUS ANSWER ("For peaceful evening
   walks and bird watching, the Mahi River..."), not in the profile. Two
   messages earlier, asked "do you know me?", Ally had listed that
   profile itself: a student and aspiring actor who moved to train with
   Barry John, likes green tea and black coffee, weekends in acting
   classes or part-time work. Nothing outdoors.

   The format was right and the content was invented. That is the subtle
   failure of Instruction 7: sounding personalised by echoing the
   suggestion back as a preference. A fact about the person is a fact
   like any other (constitution 1).

   NOTE: the profile row itself was not read - this is inferred from
   Ally's own enumeration of it. The RULE holds either way: before
   writing "you said", find the line in the ASKER PROFILE that says it.

   Run: node --test --experimental-strip-types tests/unit/reason-comes-from-the-profile.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const P = readFileSync(
  new URL("../../src/frontend/lib/prompts/chatbot-city-answer.v17.md", import.meta.url), "utf8");
const COMPOSE = readFileSync(
  new URL("../../src/frontend/lib/prompts/compose.ts", import.meta.url), "utf8");

describe("a named reason has to be in the profile", () => {
  test("v17 is live", () => {
    assert.match(COMPOSE, /CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v17\.md"/);
  });

  test("the rule names the source, and the trap", () => {
    assert.match(P, /THE REASON MUST COME FROM THE PROFILE BLOCK, NOT FROM THE\s*\n?\s*CONVERSATION\./);
    assert.match(P, /Before writing "you said", "you like" or "you told me", FIND THE LINE\s*\n?\s*IN THE ASKER PROFILE that says it\./);
    assert.match(P, /Echoing the suggestion back as a preference is the easiest way to\s*\n?\s*sound personalised while inventing a fact about the person/);
  });

  test("the good example shows both halves coming from the profile", () => {
    assert.match(P, /Both halves of that reason are IN the profile above: "being outdoors"\s*\n?\s*and "crowded bars"\./);
  });

  test("and there is a worked example of saying the profile does not cover it", () => {
    assert.match(P, /I can't tell from what I know about you - your profile has your acting and your coffee, but nothing about walks or being outdoors\./);
    assert.match(P, /It does not\s*\n?\s*borrow "evening walks and bird watching" from the results and hand it\s*\n?\s*back as something she said/);
  });

  test("it does not weaken the personalisation rule it sits under", () => {
    assert.match(P, /ANSWER IT FROM THE PROFILE, AND NAME THE REASON\./);
    assert.match(P, /IF THE PROFILE DOES NOT SAY\. Say so plainly and ask the ONE thing/);
  });
});
