/* PM 2026-12-28: "Loading still." The area card sat on "Preparing a
   recommendation for Padgol" and never cleared.

   It was not a slow fetch. The request log:

     POST /home   status 404   duration 0.36s

   A 404 on a server action is a STALE ACTION ID - the page had been open
   since an earlier build and posted an id the deployed one does not have.
   The action never ran, so useFormStatus never stopped being pending, and
   the overlay had no other way out: it is driven by that flag and nothing
   else.

   A deploy is the common cause, but anything that stops the action
   returning looks identical from the screen. So the wait is bounded.

   Run: node --test --experimental-strip-types tests/unit/loader-cannot-hang.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const SRC = readFileSync(
  new URL("../../src/frontend/components/AreaSelect.tsx", import.meta.url), "utf8");

/* PM 2026-12-29, the SAME bug seen from the other side. Bounding the wait
   fixed the overlay that never cleared, but the reported screen was the
   opposite: NO loader at all. A 404 does not leave useFormStatus pending -
   it flips pending true then false inside 0.36s, so the note unmounted
   before anyone saw it while the rail still showed the old area.

   useFormStatus can only report an action that RUNS. So the area dropdown
   also raises the card from its own state (`force`), set on the pick and
   cleared when the `current` prop catches up - the only honest proof the
   server took the gesture. Everything below still holds; it is now keyed
   on `active` (pending OR forced) rather than on `pending` alone. */
describe("the wait has an end", () => {
  test("a timer starts when the action goes pending", () => {
    assert.match(SRC, /const \[tooLong, setTooLong\] = useState\(false\);/);
    assert.match(SRC, /const active = pending \|\| Boolean\(force\);/,
      "the card is raised by a running action OR by the dropdown's own flag");
    assert.match(SRC, /if \(!started\) return;/,
      "before the action has started there is no timer at all");
    assert.match(SRC, /const t = setTimeout\(\(\) => setTooLong\(true\), [0-9_]+\);/);
  });

  test("and it is cleared when the action returns, so a fast one never trips it", () => {
    assert.match(SRC, /if \(!active\) \{ setTooLong\(false\); return; \}/);
    assert.match(SRC, /return \(\) => clearTimeout\(t\);/);
  });

  /* PM 2026-12-29, third report: the card appeared on a pick that then
     SUCCEEDED unaided. There is ONE bound, not two.

     The earlier split rested on "once the POST returns, nothing more is
     coming". False: the action only records the area, and revalidatePath
     then triggers the RSC re-render that rebuilds the rail. `current`
     cannot move until that lands, so the gap between the POST returning
     and the area changing is routinely seconds. A 4s give-up in that
     window made the false alarm the EXPECTED outcome of a healthy pick. */
  test("the bound clears a real build, which is two rails of 9s each", () => {
    const ms = Number(/setTooLong\(true\), ([0-9_]+)\)/.exec(SRC)![1]!.replace(/_/g, ""));
    /* PM 2026-12-29 raised it to 30s: the card was still arriving while a
       real pick was working. */
    assert.ok(ms >= 30_000, `must not fire while a genuine build runs, got ${ms}ms`);
    assert.ok(ms <= 45_000, `but must fire before the person gives up, got ${ms}ms`);
  });

  test("the give-up card is the SAME card as the loader, one state on", () => {
    /* PM 2026-12-29: "it should look consistent with the existing loader -
       row 1 Ally, row 2 the message". Both cards open with the wordmark,
       so the two read as one card changing its mind, not two panels. */
    const give = SRC.slice(SRC.indexOf("if (tooLong)"), SRC.indexOf("const name = neutral"));
    assert.match(give, /<AllyMark \/>/, "row 1 is the ally wordmark");
    assert.ok(give.indexOf("<AllyMark />") < give.indexOf("This is taking longer"),
      "and it comes BEFORE the message");
    assert.match(give, /className="btn"/, "the reload button is the black .btn, not the outlined .btn2");
    assert.doesNotMatch(give, /className="btn2"/);
    /* one definition, both cards */
    assert.equal((SRC.match(/<AllyMark \/>/g) ?? []).length, 2);
    assert.match(SRC, /function AllyMark\(\)/);
  });

  test("the wait covers the revalidation render, not just the POST", () => {
    const body = SRC.slice(SRC.indexOf("function FetchingNote"), SRC.indexOf("\nexport function"));
    assert.doesNotMatch(body, /pending \? [0-9_]+ : /,
      "no shorter bound once the action has returned - the rebuild happens AFTER it returns");
    assert.match(body, /\}, \[active, started\]\);/,
      "and the bound no longer restarts when pending flips");
  });

  /* PM 2026-12-29, the second report: "ally loader for ~10ms, then the
     message, then the curation arrives with no reload". Two defects.

     ONE. `!pending` was read as "the action returned". It is also true
     BEFORE the action starts - onChange calls requestSubmit() but
     useFormStatus only goes pending on a later update - so a healthy pick
     armed the 4s give-up against itself.

     TWO. `tooLong` is only reset where active is false. After a 404
     `current` never moves, so the flag stayed true and the dead pick's
     card was still mounted when the next pick arrived: one frame of
     loader, then the stale message. */
  test("the short bound cannot arm before the action has started", () => {
    assert.match(SRC, /const \[started, setStarted\] = useState\(false\);/);
    assert.match(SRC, /useEffect\(\(\) => \{ if \(pending\) setStarted\(true\); \}, \[pending\]\);/,
      "started is set by the action going pending - nothing else can claim it");
    const body = SRC.slice(SRC.indexOf("function FetchingNote"), SRC.indexOf("\nexport function"));
    assert.match(body, /\}, \[active, started\]\);/,
      "and the give-up effect re-runs when it changes");
  });

  test("each pick starts clean - no card inherited from the one before", () => {
    assert.match(SRC, /const \[attempt, setAttempt\] = useState\(0\);/);
    assert.match(SRC, /setAttempt\(\(n\) => n \+ 1\);/, "a new attempt per dropdown gesture");
    assert.match(SRC, /key=\{attempt\}/,
      "the key discards tooLong/started instead of inheriting a dead pick's state");
  });

  test("the forced flag is raised on the pick and cleared only by the server", () => {
    assert.match(SRC, /const \[areaSubmitting, setAreaSubmitting\] = useState\(false\);/);
    assert.match(SRC, /setAreaSubmitting\(true\);/, "raised in the dropdown's onChange");
    assert.match(SRC, /useEffect\(\(\) => \{ setAreaSubmitting\(false\); \}, \[current\]\);/,
      "cleared when `current` catches up - NOT when pending goes false, which a 404 does in 0.36s");
  });
});

describe("what it says when it gives up", () => {
  test("it stops claiming to be working", () => {
    assert.match(SRC, /This is taking longer than it should\./);
    assert.ok(SRC.indexOf("if (tooLong)") < SRC.indexOf("Preparing a recommendation"),
      "the give-up card replaces the working card, it does not sit beside it");
  });

  test("it reassures, because nothing WAS lost", () => {
    assert.match(SRC, /Nothing you did was lost\./);
  });

  test("and offers the one thing that fixes a stale action id", () => {
    assert.match(SRC, /window\.location\.reload\(\)/);
    assert.match(SRC, /Reload the page/);
    assert.match(SRC, /minHeight: 44/, "a real tap target, like every other control");
  });

  test("the reload is guarded - this screen must not be able to throw", () => {
    assert.match(SRC, /try \{ window\.location\.reload\(\); \} catch/);
  });
});

describe("hook order is not disturbed", () => {
  test("both hooks run BEFORE the early return", () => {
    const start = SRC.indexOf("function FetchingNote");
    /* To the NEXT top-level declaration, not the first "\n}" - the body is
       full of closing braces (JSX, objects) and slicing at one of those
       cut the test off before the hooks it is checking. */
    const next = SRC.indexOf("\nexport function", start);
    const body = SRC.slice(start, next === -1 ? undefined : next);
    assert.ok(body.indexOf("useState(false)") < body.indexOf("if (!active) return null;"),
      "useState above the return");
    assert.ok(body.indexOf("useEffect(") < body.indexOf("if (!active) return null;"),
      "useEffect above the return");
  });
});
