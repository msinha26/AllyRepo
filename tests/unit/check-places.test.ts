/* PM 2026-12-29, added to the live prompt as Instruction 6:

     "CHECK PLACES: Before naming a place, confirm that a source puts it
      in {settle in city}. If it is in another city, leave it out. Never
      call places close, nearby or walkable unless a source gives the
      distance. State visiting hours when a source lists them. If an
      earlier answer in this session was wrong, correct it in the first
      sentence, then answer."

   Two of these had no rule at all. The Guardrails already said Ally
   answers about this city only, but at the level of the ANSWER - an
   answer can be "about Anand" and still list a museum in Vadodara, which
   is the level the rule was being lost at. And nothing anywhere stopped
   the model calling somewhere "a short walk": Ally computes distances in
   code for every curation card, and prose was the one place it was free
   to guess them.

   Run: node --test --experimental-strip-types tests/unit/check-places.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const P = readFileSync(
  new URL("../../src/frontend/lib/prompts/chatbot-city-answer.v15.md", import.meta.url), "utf8");
const COMPOSE = readFileSync(
  new URL("../../src/frontend/lib/prompts/compose.ts", import.meta.url), "utf8");

describe("CHECK PLACES is in the live prompt", () => {
  test("v15 is live", () => {
    assert.match(COMPOSE, /CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v15\.md"/);
  });

  test("a source must put the place in the settle-in city", () => {
    assert.match(P, /6\. CHECK PLACES\. Before naming a place, confirm that a source puts it in\s*\n?\s*\{city\}\./);
    assert.match(P, /If it is in another city, leave it out/);
    assert.match(P, /do not mention it as\s*\n?\s*an aside, a comparison or a day trip/,
      "the loophole that keeps a wrong-city place in the answer");
  });

  test("close, nearby and walkable are claims about distance", () => {
    assert.match(P, /NEVER CALL A PLACE CLOSE, NEARBY OR WALKABLE unless a source gives the\s*\n?\s*distance\./);
    assert.match(P, /"Just around the corner", "a short walk", "not far" are all\s*\n?\s*the same claim/);
    assert.match(P, /Where a source does give a distance or a travel time, you may state it/,
      "a sourced distance is still sayable");
  });

  test("visiting hours are stated, never inferred", () => {
    assert.match(P, /STATE VISITING HOURS when a source lists them, as the source lists\s*\n?\s*them/);
    assert.match(P, /Never infer that\s*\n?\s*somewhere is open now\./);
  });

  test("a wrong earlier answer is corrected first, not left standing", () => {
    assert.match(P, /CORRECT\s*\n?\s*IT IN THE FIRST SENTENCE, then answer the new question\./);
    assert.match(P, /Do not let a\s*\n?\s*wrong answer stand because the person did not challenge it\./);
  });
});

describe("it does not restate what the prompt already says", () => {
  test("the city-scope rule is referred to, not copied", () => {
    assert.match(P, /\(The scope rule in the Guardrails\s*\n?\s*says Ally answers about this city only; this is that rule applied to\s*\n?\s*each place individually/);
  });

  test("and that scope rule is still where it was", () => {
    assert.match(P, /Only the named city\. Never answer about another city/);
  });

  test("the instruction is numbered into the existing list, not bolted on", () => {
    const i = P.indexOf("5. If the results do not answer it");
    const j = P.indexOf("6. CHECK PLACES.");
    const k = P.indexOf("## Constraints");
    assert.ok(i !== -1 && j !== -1 && k !== -1 && i < j && j < k,
      "it sits at the end of Instructions, before Constraints");
  });
});
