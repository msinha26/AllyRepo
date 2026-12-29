/* PM 2026-12-29, two decisions taken from the sample Q&A review.

   CASE 2. "hey" -> "Sorry, I could not understand what you typed."
   Correct response: "Hey {Firstname}. How can I help you settle into
   {city}". A greeting is greeted back with "Hey" - the person said
   hello, and the reply should sound like one. "Hi" stays on a refusal,
   where "Hey" would read as breezy about having just said no.

   CASE 4. "Tell me more" -> "I don't have reliable, current information
   about Anand... The results that came back are about music albums,
   chess players, farming, and podcasts named 'Tell Me More'." Widening
   the SEARCH against the previous question guesses which of two things
   was meant. Correct response: ask which. It costs no search and no
   model call, and it cannot be wrong.

   Run: node --test --experimental-strip-types tests/unit/greeting-wording-and-clarify.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { greetingReply, clarifyFollowUp } from "../../src/frontend/lib/chatbot.ts";
import { doesNotStandAlone, hasNoTopicOfItsOwn } from "../../src/frontend/lib/cityAnswer.ts";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");

describe("a greeting sounds like one", () => {
  test("the wording the PM asked for", () => {
    assert.equal(greetingReply("Anand"), "How can I help you settle into Anand?");
  });

  test("and it opens with Hey, where a refusal opens with Hi", () => {
    assert.match(STORE, /const greeted = \(text: string, opener = "Hi"\): string =>/);
    assert.match(STORE, /`\$\{opener\} \$\{firstName\}\. \$\{text\}`/);
    assert.match(STORE, /verdict\.kind === "greeting" \? "Hey" : "Hi"/);
  });

  test("with no name set it is still a sentence", () => {
    assert.doesNotMatch(greetingReply("Anand"), /\{|\}/);
    assert.equal(greetingReply(""), "How can I help you settle in?");
  });
});

describe("a thin follow-up is asked about, not guessed at", () => {
  test("the reported one carries no topic at all - clarify", () => {
    for (const q of ["Tell me more", "tell me more", "more", "why?", "what else?"]) {
      assert.ok(hasNoTopicOfItsOwn(q), `${JSON.stringify(q)} is two readings at once`);
    }
  });

  test("but a follow-up with ONE topic word is answered, not interrogated", () => {
    /* "and tomorrow?" after a weather answer points back too - and
       "tomorrow" says which way. Asking "did you mean...?" there would
       be obtuse; the search widening handles it. */
    for (const q of ["and tomorrow?", "what about schools", "ok. tell memore"]) {
      assert.ok(!hasNoTopicOfItsOwn(q), `${JSON.stringify(q)} says which way`);
      assert.ok(doesNotStandAlone(q), "it still cannot be searched as typed");
    }
  });

  test("an opener inside a real question does NOT make it thin", () => {
    /* The PM's case 5 - this exact sentence - must be ANSWERED. It
       contains "tell me more", and an opener test applied to the whole
       string called a six-topic-word question thin. */
    assert.ok(!doesNotStandAlone(
      "I meant tell me more about Anand in terms of the best places for me to explore"));
  });

  test("a real question still does", () => {
    for (const q of ["where can I find a dentist", "best schools nearby",
                     "which hospital do people here trust"]) {
      assert.ok(!doesNotStandAlone(q), `${JSON.stringify(q)} is answerable as typed`);
    }
  });

  test("the question names both readings, and quotes the last answer short", () => {
    const m = clarifyFollowUp("Anand", "Anand is best known as the Milk Capital of India, the epicentre of the White Revolution and home to Amul.");
    assert.match(m, /^I am sorry, I didn't quite get it\./);
    assert.match(m, /more about Anand/);
    assert.match(m, /or more about what I just said/);
    assert.match(m, /Milk Capital of India/, "the person must recognise which answer is meant");
    assert.ok(m.length < 240, `kept short, got ${m.length}`);
  });

  test("it is asked BEFORE any search runs, and only when there is an answer to name", () => {
    assert.match(STORE, /const lastAnswer = \[\.\.\.s\.messages\]\.reverse\(\)\.find\(\(m\) => m\.role === "ally"\);/);
    /* PM 2026-12-30: and never for a question about the PERSON - see
       suitable-for-me.test.ts. */
    assert.match(STORE, /if \(lastAnswer && hasNoTopicOfItsOwn\(question\) && !asksAboutFit\(question\)\) \{/);
    const i = STORE.indexOf("if (lastAnswer && hasNoTopicOfItsOwn(question) && !asksAboutFit(question))");
    const j = STORE.indexOf("const sourcedAnswer = async");
    assert.ok(i !== -1 && j !== -1 && i < j, "no search, no model call");
  });

  test("a thin FIRST message is left to the garbage gate, not clarified against nothing", () => {
    assert.match(STORE, /lastAnswer &&/, "no previous answer means nothing to disambiguate against");
  });
});
