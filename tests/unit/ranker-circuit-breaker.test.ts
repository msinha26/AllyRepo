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
    assert.match(SRC, /name === "AbortError" \|\| name === "TimeoutError"/);
    /* NOT a bare TypeError. Node reports a dead socket as
       TypeError("fetch failed") - but so is any ordinary programming
       mistake in this file, and tripping the breaker on one of those
       would disable ranking for 30s because of a BUG. Found exactly that
       way: a harness passing a wrong-shaped person cooled the ranker
       down. The message is what distinguishes them. */
    const predicate = SRC.slice(SRC.indexOf("const worthCoolingDown ="),
                                SRC.indexOf("if (worthCoolingDown)"));
    assert.ok(!/name === "TypeError"/.test(predicate),
      "a code TypeError must not disable ranking");
    for (const code of ["ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN"]) {
      assert.ok(SRC.includes(code), `${code} is a real network fault and should trip it`);
    }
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

describe("the two timeouts must not fight each other", () => {
  test("the ranker aborts BEFORE the rail gives up", () => {
    /* PM 2026-12-28. Lowering the rail cap to 9s (so two sequential builds
       fit inside the platform's ~30s limit) left this at 10s - ABOVE the
       cap - so the rail died first and the ranker's own timeout became
       unreachable. The difference is what the person sees: when the ranker
       aborts, the rail still returns the list it just built in Ally's own
       order; when the RAIL times out, the screen falls back to the LAST
       GOOD list, which is older. */
    const STORE = readFileSync(
      new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
    const num = (src: string, name: string) =>
      Number(new RegExp(`${name} = ([0-9_]+)`).exec(src)![1]!.replace(/_/g, ""));
    const ranker = num(SRC, "TIMEOUT_MS");
    const rail = num(STORE, "RAIL_BUILD_TIMEOUT_MS");
    assert.ok(ranker < rail,
      `the ranker (${ranker}ms) must abort before the rail gives up (${rail}ms)`);
  });

  test("and it is generous against the latency actually measured", () => {
    /* The real call - full composed prompt, json_schema reply, 11
       candidates - answered in 4.05s. The budget must clear that with
       room, or a healthy call gets cut off. */
    const ranker = Number(/TIMEOUT_MS = ([0-9_]+)/.exec(SRC)![1]!.replace(/_/g, ""));
    assert.ok(ranker >= 5_000, `a measured 4.05s call must fit, got ${ranker}ms`);
  });
});
