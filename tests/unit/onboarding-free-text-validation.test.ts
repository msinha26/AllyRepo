/* PM 2026-12-28: "check the validation logic across all onboarding
   questions. e.g. special characters such as '=', numbers are not valid
   for this question" - shown with "=========22222" accepted for "What do
   you usually drink, and how do you take it?", and the journey moving on.

   Only FOUR of the 35 questions validated anything: name, the two places
   and the money figure. The eight free-text ones took whatever was typed -
   and every one of them feeds the profile the AI writes from. A profile
   built on "=========22222" is worse than a missing answer, because the
   person is never asked again.

   The rule has to be NARROW. Real answers here are often two or three
   characters, and they are not always in Latin script.

   Run: node --test --experimental-strip-types tests/unit/onboarding-free-text-validation.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { freeTextRejection, FREE_TEXT_ERROR } from "../../src/frontend/lib/onboarding.ts";
import { COULD_NOT_UNDERSTAND } from "../../src/frontend/lib/chatbot.ts";

describe("THE REPORTED INPUT, and its family", () => {
  test('"=========22222" is refused', () => {
    assert.equal(freeTextRejection("=========22222"), FREE_TEXT_ERROR);
  });

  test("digits alone, symbols alone, and a single stray letter", () => {
    for (const bad of ["22222", "12345", "=====", "!!!", "...", "----", "@#$%", "a", "7a", "#1"]) {
      assert.equal(freeTextRejection(bad), FREE_TEXT_ERROR, `${JSON.stringify(bad)} must be refused`);
    }
  });

  test("and the placeholders the rest of the app already refuses", () => {
    /* Same rule, imported - not a second list with different wording. */
    assert.equal(freeTextRejection("test"), COULD_NOT_UNDERSTAND);
    assert.equal(freeTextRejection("asdfgh"), COULD_NOT_UNDERSTAND);
  });
});

describe("a real answer is never refused - these are SHORT questions", () => {
  test("the examples the drink question itself offers", () => {
    for (const ok of ["filter coffee", "chai", "green tea", "fresh juice", "none of it"]) {
      assert.equal(freeTextRejection(ok), null, `${ok} must pass`);
    }
  });

  test("two letters is an answer", () => {
    for (const ok of ["no", "tea", "none", "nothing", "I don't"]) {
      assert.equal(freeTextRejection(ok), null, `${ok} must pass`);
    }
  });

  test("NON-LATIN SCRIPT passes - this app is used in India", () => {
    /* \p{L}, not [a-z]: her own area names come back in Gujarati. */
    for (const ok of ["ચા", "चाय", "காபி", "চা"]) {
      assert.equal(freeTextRejection(ok), null, `${ok} must pass`);
    }
  });

  test("letters mixed with numbers and punctuation pass", () => {
    for (const ok of ["2 cups of chai", "Flat 4, MG Road", "coffee - no sugar", "chai @ 6am"]) {
      assert.equal(freeTextRejection(ok), null, `${ok} must pass`);
    }
  });

  test("a long dictated answer passes untouched", () => {
    assert.equal(freeTextRejection(
      "I am moving here to learn theater acting from Barry John, and that is why I moved to Delhi."), null);
  });
});

describe("blank is 'unanswered', not 'invalid'", () => {
  test("an empty box returns no error here", () => {
    /* The mandatory rule owns that case; two errors for one empty box
       would be one too many. */
    for (const blank of ["", "   ", "\n"]) assert.equal(freeTextRejection(blank), null);
  });
});

describe("every free-text question is actually wired to it", () => {
  const SRC = readFileSync(
    new URL("../../src/frontend/lib/onboarding.ts", import.meta.url), "utf8");

  test("all eight carry validate: freeTextRejection", () => {
    const n = (SRC.match(/validate: freeTextRejection,/g) ?? []).length;
    assert.equal(n, 8, "about_you, anchor_address, passion, food_drink, weekdays, weekends, free_time, hopes");
  });

  test("and no free-text question is left without a validate", () => {
    const blocks = SRC.split(/\n    key: "/).slice(1);
    const unguarded: string[] = [];
    for (const b of blocks) {
      const key = b.slice(0, b.indexOf('"'));
      const type = /type: "([a-z_]+)"/.exec(b)?.[1] ?? "-";
      if ((type === "text" || type === "long") && !/\n\s*validate:/.test(b)) unguarded.push(key);
    }
    assert.deepEqual(unguarded, [], "a new free-text question must come with a validate");
  });

  test("the rule is imported, not restated", () => {
    assert.match(SRC, /import \{ asksNothing, COULD_NOT_UNDERSTAND \} from "\.\/chatbot\.ts";/);
    assert.ok(!/aeiou/.test(SRC), "the gibberish test lives in chatbot.ts and nowhere else");
  });
});
