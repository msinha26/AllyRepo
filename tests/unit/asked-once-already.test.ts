/* PM 2026-12-30: "Review why the same question screen - things you
   dislike - noisy places was repeated. It was the 15th question and a
   prior question too."

   It was not a loop, and there is no duplicate definition. `absolute_nos`
   is asked in TWO places on purpose:

     1. as one of the guided sentences inside Tell Me About Yourself -
        seeded "What I really don't like is " (sentence 14 in her own
        stored answers), and
     2. as its own screen, "Anything you dislike and would never want Ally
        to suggest?"

   The five LIST questions are deliberately exempt from "a question
   already answered is never asked again" - PM 2026-12-04, "it can happen
   that the user likes biryani also, and chicken also" - so the screen
   comes back with what was said already showing, for more to be added.

   The intent is right; the WORDING was not. Asked the identical question
   a second time, a person reads it as Ally having forgotten. PM chose:
   keep the screen, reword it when pre-filled, and say the answer is
   saved.

   Run: node --test --experimental-strip-types tests/unit/asked-once-already.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { ALREADY_SAVED_NOTE, QUESTIONS, askForMorePrompt } from "../../src/frontend/lib/onboarding.ts";
import { LIST_QUESTIONS } from "../../src/frontend/lib/clarify.ts";

const FLOW = readFileSync(
  new URL("../../src/frontend/app/onboarding/OnboardingFlow.tsx", import.meta.url), "utf8");

describe("the question is defined once - the repeat was never a duplicate", () => {
  test("no key appears twice", () => {
    const seen = new Map<string, number>();
    for (const q of QUESTIONS) seen.set(q.key, (seen.get(q.key) ?? 0) + 1);
    assert.deepEqual([...seen].filter(([, n]) => n > 1), []);
  });

  test("and absolute_nos is one of the five that come back on purpose", () => {
    assert.ok(LIST_QUESTIONS.includes("absolute_nos"));
  });
});

describe("a list question asked again asks for MORE", () => {
  test("every one of them has a second wording", () => {
    for (const k of LIST_QUESTIONS) {
      const more = askForMorePrompt(k);
      assert.ok(more && more.trim() !== "", `${k} has no second wording`);
    }
  });

  test("and it is a different sentence from the first asking", () => {
    for (const k of LIST_QUESTIONS) {
      const first = QUESTIONS.find((q) => q.key === k)?.prompt ?? "";
      assert.notEqual(askForMorePrompt(k), first, `${k} asks the identical question twice`);
    }
  });

  test("the reported one reads as an invitation, not a repeat", () => {
    assert.equal(askForMorePrompt("absolute_nos"),
      "Anything else you'd never want Ally to suggest?");
  });

  test("food, drinks and languages collide the same way and are covered too", () => {
    assert.equal(askForMorePrompt("food_veg"), "Anything else about how you eat?");
    assert.equal(askForMorePrompt("food_drink"), "Anything else you drink?");
    assert.equal(askForMorePrompt("languages"), "Any other languages you speak?");
  });

  test("a question that is NOT a list question has none", () => {
    assert.equal(askForMorePrompt("name"), null);
    assert.equal(askForMorePrompt("spend_max"), null);
  });
});

describe("the screen only rewords when there IS an answer", () => {
  test("it checks for a stored, non-blank one", () => {
    assert.match(FLOW, /const alreadySaid =\s*\n?\s*LIST_QUESTIONS\.includes\(q\.key\) && String\(answers\[q\.key\] \?\? ""\)\.trim\(\) !== "";/);
  });

  test("and falls back to the original wording otherwise", () => {
    assert.match(FLOW, /\(alreadySaid \? askForMorePrompt\(q\.key\) : null\)\s*\n?\s*\?\? q\.promptFor\?\.\(answers\) \?\? q\.prompt;/,
      "promptFor still wins for everyone who has not answered");
  });

  test("the second asking explains itself", () => {
    assert.match(FLOW, /\{alreadySaid && \(/);
    assert.match(FLOW, /\{ALREADY_SAVED_NOTE\}/);
    assert.match(ALREADY_SAVED_NOTE, /saved/);
    assert.match(ALREADY_SAVED_NOTE, /Add anything else/);
  });
});
