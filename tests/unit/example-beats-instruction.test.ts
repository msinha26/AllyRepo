/* PM 2026-12-30: "do you know me?" came back with

     "I don't have a reliable, current answer for that in Anand - I'd
      rather say so than guess."

   That sentence is not a fallback in the code. It is THIS PROMPT'S OWN
   WORKED EXAMPLE for a question the search cannot answer.

   v15 had already told the model to answer these from the profile
   (Instruction 7), and the fix that lets them reach the model at all -
   skipping the empty-search bail - was live and working. The model got
   there, saw an empty results list, and copied the nearest EXAMPLE.

   An example outranks an instruction, every time. So the no-answer
   example now says it is for a CITY question, and there are two worked
   examples of answering from the profile with an empty results list.

   Run: node --test --experimental-strip-types tests/unit/example-beats-instruction.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const P = readFileSync(
  new URL("../../src/frontend/lib/prompts/chatbot-city-answer.v18.md", import.meta.url), "utf8");
const COMPOSE = readFileSync(
  new URL("../../src/frontend/lib/prompts/compose.ts", import.meta.url), "utf8");

describe("the example that was being copied is scoped", () => {
  test("v18 is live", () => {
    assert.match(COMPOSE, /CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v18\.md"/);
  });

  test("the no-answer example says it is for a CITY question", () => {
    assert.match(P, /Question: <a CITY question the search results do not cover>/);
    assert.match(P, /That sentence is ONLY for a question about the CITY that the results do\s*\n?\s*not answer\./);
  });

  test("and says outright that an empty results list is not a reason to use it", () => {
    assert.match(P, /An empty\s*\n?\s*SEARCH RESULTS list is normal for the two examples below and is not a\s*\n?\s*reason to say this\./);
  });
});

describe("there are worked examples of answering from the profile", () => {
  test("do you know me", () => {
    assert.match(P, /Question: do you know me\?/);
    assert.match(P, /"answer": "I do - you're Meha, settling into Anand/);
  });

  test("is it suitable for me - with the reason named", () => {
    assert.match(P, /Question: is it suitable for me\?/);
    assert.match(P, /Yes - you said you like being outdoors/,
      "the answer must name WHICH thing about them makes it so");
  });

  test("both show an ASKER PROFILE in the user turn, as the real call does", () => {
    /* v17 added a third: the one where the profile does NOT cover what
       was asked, and Ally says so instead of borrowing a preference
       from the suggestion. */
    assert.equal((P.match(/User: ASKER PROFILE:/g) ?? []).length, 3);
  });

  test("and the person example cites nothing, because there is nothing to cite", () => {
    assert.match(P, /settling into Anand[\s\S]{0,220}"sources": \[\]/);
  });
});
