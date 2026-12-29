/* PM 2026-12-29, reported for the second time: "The gap between last row
   and 2nd last row must be removed."

   The bubble is white-space: pre-wrap, so any blank line in the model's
   text draws a real empty line - much taller than the 1.35 leading a
   soft-wrapped line gets, which is why one gap looks wrong while every
   other line sits tight.

   The first pass normalised \r\n and stripped trailing SPACE and TAB. That
   is not the whole of whitespace: U+2028 and U+2029 break a line in CSS
   exactly like \n but /\n{2,}/ never sees them, and a "blank" line holding
   a no-break space stayed non-empty, so the run was never a run.

   Run: node --test --experimental-strip-types tests/unit/no-gap-in-a-bubble.test.ts */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { tidyAnswerText } from "../../src/frontend/lib/chatbot.ts";

const noBlankLine = (s: string) => assert.doesNotMatch(s, /\n\s*\n/, `blank line survived: ${JSON.stringify(s)}`);

describe("no invisible character can hold a line open", () => {
  test("the reported sentence, however it was broken", () => {
    const tail = "I'm happy to share more\nonce I understand what you're looking for.";
    for (const sep of ["\n\n", "\n \n", "\u2028\u2028", "\u2029", "\n\u00a0\n", "\n\u2003\n", "\r\n\r\n"]) {
      const out = tidyAnswerText(tail.replace("\n", sep));
      noBlankLine(out);
      assert.match(out, /share more once I understand/,
        `an unfinished sentence must rejoin across ${JSON.stringify(sep)}`);
    }
  });

  test("the other reported one, mid-answer", () => {
    const out = tidyAnswerText(
      "Art lovers also appreciate the local handicrafts\u2028\u2028like murals and sculptures, "
      + "which you can find in dedicated spots around town.");
    noBlankLine(out);
    assert.match(out, /handicrafts like murals/);
  });

  test("tabs, NBSP and en-spaces collapse to one ordinary space", () => {
    const out = tidyAnswerText("Anand is\u00a0 \t known\u2002for milk.");
    assert.equal(out, "Anand is known for milk.");
  });
});

describe("what SHOULD break still breaks", () => {
  test("a deliberate single break is kept", () => {
    const out = tidyAnswerText("Three things to try.\nMilk at Amul.\nMurals in town.");
    assert.equal(out.split("\n").length, 3, "sentences that END cleanly keep their own lines");
    noBlankLine(out);
  });

  test("a list keeps one item per line", () => {
    const out = tidyAnswerText("Try these:\n- Amul dairy\n- Sardar Patel park\n- the murals");
    assert.equal(out.split("\n").length, 4);
    noBlankLine(out);
  });

  test("a list item is never glued onto the line above it", () => {
    const out = tidyAnswerText("Some places worth a look\n- Amul dairy");
    assert.match(out, /worth a look\n- Amul dairy/,
      "the line above has no full stop, but a list marker still starts a line");
  });

  test("nothing is lost, whatever the whitespace", () => {
    const out = tidyAnswerText("  one\u2028\u2028two\u00a0\u00a0three \n\n four  ");
    for (const w of ["one", "two", "three", "four"]) assert.match(out, new RegExp(w));
  });
});
