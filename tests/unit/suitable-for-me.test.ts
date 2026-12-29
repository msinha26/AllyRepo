/* PM 2026-12-30: after an answer about evening walks by the Mahi River,
   the person asked "is it suitable for me?" and got:

     "Anand's evenings can be a great time to rest, connect, or learn
      something new. A quiet walk with a cup of green tea or black coffee
      is a simple way to unwind... If you enjoy creative activities,
      evenings are also a good time to sketch, journal, or plan a small
      gathering..."

   Every sentence of that is true of anybody, which is how you can tell
   none of it came from the profile. "Is it suitable for me?" is a
   question about the PERSON, not the city - no search can answer it, and
   the ASKER PROFILE is right there in the same call.

   Run: node --test --experimental-strip-types tests/unit/suitable-for-me.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const P = readFileSync(
  new URL("../../src/frontend/lib/prompts/chatbot-city-answer.v16.md", import.meta.url), "utf8");
const COMPOSE = readFileSync(
  new URL("../../src/frontend/lib/prompts/compose.ts", import.meta.url), "utf8");
const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
import { asksAboutFit, asksAboutThePerson } from "../../src/frontend/lib/chatbot.ts";

describe("a question about the person is answered from the profile", () => {
  test("v16 is live", () => {
    assert.match(COMPOSE, /CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v16\.md"/);
  });

  test("the shapes a person actually uses are named", () => {
    assert.match(P, /7\. IS IT SUITABLE FOR ME\?/);
    for (const q of ["is it suitable for me\\?", "would I like it\\?", "is this for me\\?", "should I\\?"]) {
      assert.match(P, new RegExp(q), `${q} must be recognised`);
    }
  });

  test("and it says WHY, from a named thing about them", () => {
    assert.match(P, /ANSWER IT FROM THE PROFILE, AND NAME THE REASON\./);
    assert.match(P, /what they like, what is on their absolute-nos, their food, their\s*\n?\s*profession, how they spend a weekend/);
  });

  test("the test for a bad answer is stated, not just the rule", () => {
    assert.match(P, /it would be true of\s*\n?\s*anybody, which is how you can tell it did not come from the profile/);
  });

  test("an empty profile is said so, never papered over", () => {
    assert.match(P, /IF THE PROFILE DOES NOT SAY\. Say so plainly and ask the ONE thing/);
    assert.match(P, /never invent a preference to justify a\s*\n?\s*yes/);
    assert.match(P, /If it clashes with an absolute-no, say no and say which\./);
  });
});

describe("a question only the profile can answer reaches the model at all", () => {
  test("an empty search no longer refuses it", () => {
    const CA = readFileSync(
      new URL("../../src/frontend/lib/cityAnswer.ts", import.meta.url), "utf8");
    assert.match(CA, /if \(found\.length === 0 && !asksAboutThePerson\(question\)\) \{/,
      "returning null here means the model never sees the profile");
  });

  test("the question shapes are recognised", () => {
    for (const q of ["what do you know about me?", "do you know me?",
                     "who am I?", "what's in my profile?", "is it suitable for me?"]) {
      assert.ok(asksAboutThePerson(q), `${JSON.stringify(q)} can only come from the profile`);
    }
  });

  test("and an ordinary city question is NOT one", () => {
    for (const q of ["what is the best thing to do in the evenings?",
                     "where can I find a dentist", "what is this city known for"]) {
      assert.ok(!asksAboutThePerson(q), `${JSON.stringify(q)} is answered from the web`);
    }
  });

  test("the prompt says the profile is the source, and an empty search is not a refusal", () => {
    assert.match(P, /AN EMPTY SEARCH IS NOT A REFUSAL HERE\./);
    assert.match(P, /do not say you\s*\n?\s*have no reliable answer when you were handed the answer/);
    assert.match(P, /THE SAME IS TRUE OF "WHAT DO YOU KNOW ABOUT ME\?"/);
    assert.match(P, /This is NOT a question about\s*\n?\s*how Ally works/,
      "that one has its own refusal and this is not it");
  });
});

describe("the profile it needs is still being sent", () => {
  test("likes, absolute-nos and the rest reach the call", () => {
    for (const f of [/Likes: /, /Dislikes \/ absolute nos \(NEVER suggest these\)/,
                     /Profession: /, /Weekends: /, /Their own profile summary/]) {
      assert.match(STORE, f, `${f} must be in the profile context`);
    }
  });

  test("a fit question is never swallowed by the clarifier first", () => {
    /* "should I?" and "is this for me?" carry no topic word at all, so
       the clarifier would have asked which of two things was meant -
       and their referent is not in doubt. Without this, Instruction 7
       was unreachable for half the phrasings it names. */
    assert.match(STORE, /if \(lastAnswer && hasNoTopicOfItsOwn\(question\) && !asksAboutFit\(question\)\) \{/);
    for (const q of ["is it suitable for me?", "would I like it?",
                     "is this for me?", "should I?", "does it suit me?"]) {
      assert.ok(asksAboutFit(q), `${JSON.stringify(q)} asks about the person`);
    }
  });

  test("and an ordinary follow-up is still clarified", () => {
    for (const q of ["Tell me more", "more", "why?"]) {
      assert.ok(!asksAboutFit(q), `${JSON.stringify(q)} is not a fit question`);
    }
  });
});
