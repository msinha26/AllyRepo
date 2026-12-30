/* PM 2026-12-30: "can someone tell me the difference between distance and
   displacement?" on Find Company was refused with

     "This question doesn't require company - Ally can answer it in the
      Home chat. Please revise your question..."

   The first half is right: it needs no company. The second half is a
   dead end. The Home chat is CITY-ONLY and would refuse a physics
   question with "I can respond to questions pertaining to Anand only" -
   so the person is sent from one refusal to another, by Ally's own
   advice. A general-knowledge question is simply not what Ally is for,
   and saying so is kinder than promising an answer that will not come.

   Run: node --test --experimental-strip-types tests/unit/not-company-message.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const r = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const PAGE = r("src/frontend/app/(app)/chats/new/page.tsx");
const VET = r("src/frontend/lib/companyVet.ts");
const RULES = r("src/frontend/lib/rules.ts");
const PROMPT = r("src/frontend/lib/prompts/company-need.v7.md");
const COMPOSE = r("src/frontend/lib/prompts/compose.ts");
const CHATBOT = r("src/frontend/lib/chatbot.ts");

describe("the message no longer sends anyone to a dead end", () => {
  test("every copy of it says the same new thing", () => {
    for (const [name, src] of [["page", PAGE], ["companyVet", VET],
                               ["rules", RULES], ["prompt", PROMPT]] as const) {
      assert.match(src, /Ally may not be able to help you/, `${name} carries the new wording`);
      /* The MESSAGE, not the phrase: both the page and the prompt
         explain the old wording in prose, and a grep that reads prose is
         how a verification lies to you. The message is the phrase
         followed by "Please revise". */
      assert.doesNotMatch(src, /Home chat\.?\s*\n?\s*Please revise/,
        `${name} must not promise the Home chat`);
    }
  });

  test("the released prompt is versioned, not edited", () => {
    assert.match(COMPOSE, /COMPANY_NEED_PROMPT = "company-need\.v7\.md"/);
    assert.match(r("src/frontend/lib/prompts/company-need.v6.md"),
      /Home chat\. Please revise/, "v6 stays readable");
  });

  test("and it still says what WOULD need company", () => {
    assert.match(PAGE, /an errand, a gym\s*\n?\s*partner, someone to talk a topic through with/);
  });
});

describe("the dead end it was pointing at is real", () => {
  test("the Home chat refuses anything not about the city", () => {
    assert.match(CHATBOT, /export function cityOnlyMessage\(cityName: string\): string/);
    assert.match(CHATBOT, /I can respond to questions pertaining to \$\{cityName\} only\./);
  });
});
