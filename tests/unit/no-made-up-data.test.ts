/* PM 2026-12-29, added to the SHARED guardrail block:

     "No made-up data. Never invent, guess or fill a gap with any fact..."

   It belongs there rather than in one prompt: it is constitution 1 - every
   fact traces to a fetched source - and that is true of all 102 prompts,
   not only the ones that happened to say so themselves. The chatbot prompt
   had its own version ("NEVER FROM MEMORY", "no invented places, links,
   prices, timings or facts"); the shared block had none at all, so every
   other call relied on whatever its own author had remembered to write.

   Run: node --test --experimental-strip-types tests/unit/no-made-up-data.test.ts */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

const dir = join(import.meta.dirname, "..", "..", "src", "frontend", "lib", "prompts");
const GUARD = readFileSync(join(dir, "_guardrails.md"), "utf8");

describe("no made-up data, in the block every prompt composes", () => {
  test("the rule is there, and names what a fact is", () => {
    assert.match(GUARD, /\*\*No made-up data\.\*\* Never invent, guess or fill a gap with any fact/);
    for (const f of ["name", "place", "address", "distance", "price", "timing",
                     "phone number", "link", "date", "statistic", "quote",
                     "review", "source"]) {
      assert.match(GUARD, new RegExp(f), `${f} must be named - a list with a hole in it is an invitation`);
    }
    assert.match(GUARD, /or anything about the person/);
  });

  test("memory is never a source", () => {
    assert.match(GUARD, /Use only facts in the input for this call, or fixed text in this\s*\n?\s*prompt\. Your own memory is never a source\./);
  });

  test("a missing fact is left out, not guessed", () => {
    assert.match(GUARD, /If a fact is missing, leave it out, return the empty value, or say you\s*\n?\s*don't have it\. Never present a guess as a fact\./);
  });

  test("and popularity is a claim like any other", () => {
    assert.match(GUARD, /Never claim something is popular, trending or liked by others unless\s*\n?\s*the input says so\./);
  });

  test("every prompt composes the block, so every prompt carries it", () => {
    const prompts = readdirSync(dir).filter((f) => f.endsWith(".md") && !f.startsWith("_"));
    assert.ok(prompts.length > 50, `expected the full set, found ${prompts.length}`);
    for (const f of prompts) {
      assert.ok(readFileSync(join(dir, f), "utf8").includes("{{_guardrails.md}}"),
        `${f} must compose the shared guardrails`);
    }
  });
});
