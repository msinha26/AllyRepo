/* PM 2026-12-29 listed eight kinds a message to the home chatbot can be,
   and asked which the prompt covered. Three did not exist in it.

     GREETING ON ITS OWN - the only greeting rule was "open the first
     ANSWER with Hi <name>", which prefixes an answer to a question. A
     bare "hey" is not a question, so it fell through to the city-only
     refusal: a greeting answered with a refusal.

     UNCLEAR - the code refuses obvious gibberish before this prompt is
     reached, and the prompt could ask about an unresolved REFERENT, but a
     message simply too thin to be a question had no route. "KEY" came
     back as acting advice, because the ASKER PROFILE was the only thing
     in the call with any content in it.

     SETTLING IN - loneliness, homesickness, the stress of having moved.
     Not mentioned anywhere, so it met the city-only refusal, which is
     both wrong and unkind in the one moment this app exists for.

   And two things were said twice: the clarifying-question rule, and "I
   don't have a reliable answer" - endorsed by Instruction 5 and
   forbidden by the follow-up section.

   Run: node --test --experimental-strip-types tests/unit/chatbot-message-kinds.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const d = (f: string) => readFileSync(
  new URL(`../../src/frontend/lib/prompts/${f}`, import.meta.url), "utf8");
const P = d("chatbot-city-answer.v15.md");
const GUARD = d("_guardrails.md");
const COMPOSE = readFileSync(
  new URL("../../src/frontend/lib/prompts/compose.ts", import.meta.url), "utf8");

describe("every kind of message has a route", () => {
  test("v14 is the live prompt", () => {
    assert.match(COMPOSE, /CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v15\.md"/);
  });

  test("the kinds are decided once, at the top, first-match-wins", () => {
    assert.match(P, /WHAT KIND OF MESSAGE IS THIS\? Decide once, before anything else/);
    assert.match(P, /take\s*\n?the FIRST kind that fits/);
  });

  test("a greeting on its own is greeted back, not refused", () => {
    assert.match(P, /4\. A GREETING ON ITS OWN/);
    assert.match(P, /Greet them back in one short sentence and invite a\s*\n?\s*question about \{city\}/);
    assert.match(P, /Do NOT search, do not\s*\n?\s*refuse/);
  });

  test("unclear has its own sentence, and may not be filled from the profile", () => {
    assert.match(P, /5\. UNCLEAR/);
    assert.match(P, /"I didn't quite understand that\. Could you ask it as a full question\s*\n?\s*about \{city\} or settling in\?"/);
    assert.match(P, /NEVER fill the gap from the ASKER PROFILE/);
    assert.match(P, /The profile shapes an\s*\n?\s*answer; it never supplies the question/);
  });

  test("settling in is answered, and is not confused with distress", () => {
    assert.match(P, /6\. SETTLING IN - loneliness, homesickness, stress/);
    assert.match(P, /Acknowledge the feeling in ONE\s*\n?\s*sentence/);
    assert.match(P, /Never diagnose/);
    assert.match(P, /DISTRESS IS NOT THIS CASE/,
      "real distress outranks it and belongs to the Guardrails");
  });

  test("the three refusals keep their order and their exact sentences", () => {
    assert.match(P, /I am sorry\. I can respond to questions pertaining to \{city\} only\./);
    assert.match(P, /use Find Company in the Queries tab/);
    assert.match(P, /I am sorry, I cannot answer questions about \{category\}\. Please ask something else\./);
  });
});

describe("nothing is said twice, and nothing contradicts", () => {
  test("the reliable-answer sentence names the case it governs", () => {
    assert.match(P, /WHICH SENTENCE BELONGS TO WHICH CASE/);
    assert.match(P, /is for a question you UNDERSTOOD and\s*\n?\s*the search results do not answer/);
    assert.doesNotMatch(P, /never say "I don't have a reliable answer"\s*\n?when the earlier messages make the referent clear/,
      "the flat prohibition is gone - it contradicted Instruction 5");
  });

  test("the clarifying-question rule is stated once and referred to", () => {
    assert.match(P, /the ambiguity rule in Constraint 1 states how, and\s*\n?it is not restated here/);
  });

  test("the shared block's categories are the eight the app accepts", () => {
    assert.match(GUARD, /violence, sexual content, danger, crime,\s*\n?\s*fraud, profanity, abuse or dating/);
    assert.doesNotMatch(GUARD, /profanity, evil\.\)/,
      "an unrecognised category renders as 'this'");
  });

  test("and they are the same eight the chatbot prompt maps onto", () => {
    assert.match(P, /THE CATEGORY MUST BE ONE OF: violence, sexual content, danger, crime,\s*\n?\s*fraud, profanity, abuse, dating/);
  });
});
