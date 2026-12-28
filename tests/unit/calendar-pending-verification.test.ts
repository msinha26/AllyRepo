/* PM 2026-12-28: "Disable it. And when user hovers over it, show the
   message - 'Pending Google verification'."

   The button reached Google and came straight back with

     Error 403: access_denied

   because an unverified OAuth app admits only the test users listed on
   it. So the control was offering something it could not do, which is
   worse than not offering it: the person taps, leaves Ally, and is shown
   a Google error page about an app they did not know was unverified.

   It stays VISIBLE on purpose. Removing it would leave someone who had
   used it before wondering where it went, and says nothing about why.

   Run: node --test --experimental-strip-types tests/unit/calendar-pending-verification.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const SRC = readFileSync(
  new URL("../../src/frontend/app/(app)/rhythm/SlotCard.tsx", import.meta.url), "utf8");
/* The branch that offers the Google write - not the .ics fallback below it. */
const FORM_AT = SRC.indexOf("<form action={connectCalendarAction}>");
const BTN = SRC.slice(FORM_AT, SRC.indexOf("</form>", FORM_AT));

describe("the control cannot be used", () => {
  test("it is disabled", () => {
    assert.match(BTN, /\n\s+disabled\n/, "the attribute itself, not a class");
  });

  test("and says so to assistive tech as well as to the mouse", () => {
    assert.match(BTN, /aria-disabled="true"/);
    assert.match(BTN, /cursor: "not-allowed"/);
  });

  test("it still LOOKS like the control it is, only dimmed", () => {
    assert.match(BTN, /className="pill pill-neutral"/);
    assert.match(BTN, /opacity: 0\.55/);
  });
});

describe("hovering says why", () => {
  test("the exact words asked for", () => {
    assert.match(BTN, /title="Pending Google verification"/);
  });

  test("and the label is unchanged - this is the same button, switched off", () => {
    assert.match(BTN, /Add to Google Calendar/);
  });
});

describe("turning it back on is a deletion, not a rebuild", () => {
  test("it is still a submit button posting the same action", () => {
    assert.match(BTN, /type="submit"/);
    assert.match(BTN, /<input type="hidden" name="slotId" value=\{slot\.id\} \/>/);
    assert.match(SRC, /<form action=\{connectCalendarAction\}>/);
  });

  test("the per-write consent rule is untouched", () => {
    /* A write is its own explicit consent, per write (R-25) - the comment
       that records it must survive this change. */
    assert.match(SRC, /A write is its own explicit consent, per write \(R-25\)/);
  });

  test("the .ics fallback for people with no OAuth pair still works", () => {
    assert.match(SRC, /href=\{`\/api\/rhythm\/ics\?slot=\$\{slot\.id\}`\}/);
    assert.match(SRC, /download="ally-rhythm\.ics"/);
  });

  test("an ALREADY added slot still reports itself", () => {
    assert.match(SRC, /✓ Added to Google Calendar/);
  });
});
