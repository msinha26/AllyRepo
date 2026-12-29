/* PM 2026-12-29: "the user asks a follow-up question for the response that
   the chatbot gave just prior. AI is not able to understand it... Clarify
   and verify whether AI is provided both the context, the session context,
   as well as the user profile context before it responds."

   VERIFIED: both DO reach the model. The session goes in as real user and
   assistant turns; the profile goes in above the question as ASKER
   PROFILE. Those tests are below, because that plumbing must not silently
   rot.

   WHAT WAS MISSING was the step before. searchForCityQuestion got the raw
   words, so "ok. tell memore" went to the web as a literal query, came
   back with nothing about Anand, and the prompt's own rule - answer from
   these results alone - left the model no honest move except to ask for a
   rephrase. The answer step had the context; the step that decides what
   there is to answer FROM did not.

   Run: node --test --experimental-strip-types tests/unit/followup-is-searchable.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { resolveFollowUp } from "../../src/frontend/lib/cityAnswer.ts";

const CITY = readFileSync(new URL("../../src/frontend/lib/cityAnswer.ts", import.meta.url), "utf8");
const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");

const H = [
  { role: "user" as const, text: "what is the best thing about Anand?" },
  { role: "ally" as const, text: "Anand is often called the milk capital of India..." },
];

describe("a follow-up is searched for what it is ABOUT", () => {
  test("the reported one: 'ok. tell memore'", () => {
    const q = resolveFollowUp("ok. tell memore", H);
    assert.match(q, /best thing about Anand/, "the topic is carried forward");
    assert.match(q, /tell memore/, "and the follow-up still steers the search");
  });

  test("a bare 'why' or 'more' resolves too", () => {
    assert.match(resolveFollowUp("why?", H), /best thing about Anand/);
    assert.match(resolveFollowUp("more", H), /best thing about Anand/);
    assert.match(resolveFollowUp("what else?", H), /best thing about Anand/);
  });

  test("it resolves against what the PERSON asked, never Ally's answer", () => {
    const q = resolveFollowUp("tell me more", H);
    assert.doesNotMatch(q, /milk capital/, "Ally's own words are not a search query");
  });
});

describe("a question that stands on its own is searched as typed", () => {
  test("a full question is untouched", () => {
    const q = "where can I find a good dentist in Anand?";
    assert.equal(resolveFollowUp(q, H), q);
  });

  test("a new topic is not dragged back to the old one", () => {
    const q = "best schools nearby";
    assert.equal(resolveFollowUp(q, H), q);
  });

  test("with no history there is nothing to resolve against", () => {
    assert.equal(resolveFollowUp("tell me more", []), "tell me more");
    assert.equal(resolveFollowUp("tell me more", undefined), "tell me more");
  });

  test("a prior that is itself thin is skipped", () => {
    const thin = [{ role: "user" as const, text: "ok" }];
    assert.equal(resolveFollowUp("more", thin), "more");
  });
});

describe("both contexts still reach the model - the part that was already right", () => {
  test("the session goes in as real turns, capped", () => {
    assert.match(CITY, /\.\.\.\(history \?\? \[\]\)\.slice\(-10\)\.map\(\(m\) => \(\{/);
    assert.match(CITY, /role: m\.role === "ally" \? "assistant" : "user",/);
  });

  test("the profile goes in above the question", () => {
    assert.match(CITY, /ASKER PROFILE \(read and weigh this BEFORE answering\)/);
  });

  test("and the profile really carries who they are", () => {
    for (const f of [/`Name: \$\{me\.displayName\}`/, /City they are settling in/,
                     /Likes: /, /Dislikes \/ absolute nos \(NEVER suggest these\)/,
                     /Their own profile summary/]) {
      assert.match(STORE, f, `${f} must be in the profile context`);
    }
  });

  test("the search is given the RESOLVED query, the answer the typed one", () => {
    assert.match(CITY, /searchForCityQuestion\(resolveFollowUp\(question, history\), cityName, prefs\)/);
    assert.match(CITY, /callMistral\(question, cityName, today, found, history, profileCtx\)/,
      "the model still sees exactly what the person typed");
  });

  test("the current question no longer travels twice", () => {
    assert.match(STORE,
      /\.filter\(\(m, i, all\) => !\(i === all\.length - 1 && m\.role === "user" && m\.text === question\)\);/,
      "push('user', question) runs above this, so the trailing copy is dropped");
  });
});
