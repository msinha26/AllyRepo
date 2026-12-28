/* PM 2026-12-28: a dropdown change on Home "was loading and loading and
   loading, and then the screen loaded as something went wrong."

   The function log named it, twice in ONE request, eleven seconds apart:

     picks writer: ranking failed, Ally's own order stands
       - AbortError: This operation was aborted

   Home builds BOTH rails and each awaits rankPicks, so with the model
   unreachable every /home render burned 2 x 10s before drawing anything -
   24 of the 30 seconds that request took, for a result thrown away both
   times. The same two lines appear on production main, so this was never
   about the hydration branch.

   The fallback was always right ("Ally's own order stands"). What was
   wrong is that it was bought again and again at full price.

   Run: node --test --experimental-strip-types tests/unit/ranker-circuit-breaker.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test, beforeEach } from "node:test";
import {
  rankerIsCoolingDown, noteRankerFailure, noteRankerSuccess,
} from "../../src/frontend/lib/picksWriter.ts";

const SRC = readFileSync(
  new URL("../../src/frontend/lib/picksWriter.ts", import.meta.url), "utf8");

beforeEach(() => noteRankerSuccess());

describe("one timeout per outage, not one per rail", () => {
  test("nothing is skipped until something has actually failed", () => {
    assert.equal(rankerIsCoolingDown(), false);
  });

  test("after a failure the next rail skips the call outright", () => {
    noteRankerFailure();
    assert.equal(rankerIsCoolingDown(), true, "the second rail must not pay another 10s");
  });

  test("and it lets go again - this is a breaker, not a cache of the verdict", () => {
    const t = 1_800_000_000_000;
    noteRankerFailure(t);
    assert.equal(rankerIsCoolingDown(t + 29_000), true, "still cooling down");
    assert.equal(rankerIsCoolingDown(t + 31_000), false, "a model that recovers is used again");
  });

  test("a single good answer clears it at once", () => {
    noteRankerFailure();
    noteRankerSuccess();
    assert.equal(rankerIsCoolingDown(), false, "one good call proves it is back");
  });
});

describe("what counts as 'will fail again in a second'", () => {
  test("only transport-level faults trip the breaker", () => {
    /* A timeout, a dead socket, a 5xx or a rate limit will answer the same
       way immediately, so each is named in the predicate. */
    assert.match(SRC, /name === "AbortError" \|\| name === "TimeoutError" \|\| name === "TypeError"/);
    assert.ok(SRC.includes("mistral 5"), "a 5xx trips it");
    assert.ok(SRC.includes("mistral 429"), "a rate limit trips it");
    assert.match(SRC, /msg === "fetch failed" \|\| msg === "terminated"/);
  });

  test("a REFUSAL or a bad reply does NOT trip it", () => {
    /* Those are about this request's own content - the next rail has
       different candidates and deserves its own try. */
    assert.ok(!/worthCoolingDown[\s\S]{0,200}no content/.test(SRC),
      '"no content" must not cool the ranker down');
    assert.match(SRC, /const worthCoolingDown =/);
  });
});

describe("the fallback is unchanged - Ally's own order still stands", () => {
  test("skipping returns the candidates in the order they came", () => {
    assert.match(SRC, /if \(rankerIsCoolingDown\(\)\) return \{ order: ids, why: new Map\(\) \};/);
  });

  test("a success still clears the breaker before returning", () => {
    assert.match(SRC, /noteRankerSuccess\(\);\s*\n\s*return \{ order: applyOrder/);
  });

  test("the cooldown is short", () => {
    const m = /RANKER_COOLDOWN_MS = ([0-9_]+)/.exec(SRC);
    assert.ok(m, "named constant");
    const ms = Number(m![1]!.replace(/_/g, ""));
    assert.ok(ms >= 10_000 && ms <= 60_000, `30s-ish, got ${ms}`);
  });
});
