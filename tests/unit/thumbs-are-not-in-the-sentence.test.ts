/* PM 2026-12-29, the gap between the last and second-last row of an answer,
   reported twice.

   THE DATABASE SETTLED IT. The two reported answers carry no line break at
   all - their only non-ASCII characters are U+2014 (em dash) and U+2019
   (curly apostrophe), and a third gapped answer is plain ASCII throughout.
   So the gap was never in the words.

   It was the thumbs. ChatbotVote hides with opacity, never display:none -
   a control that leaves the layout makes the answer above it jump on
   hover - so it takes space whether or not it can be seen. As inline-flex
   it took that space INSIDE the text, and a 44px tap target (NFR 9.6)
   joining the last line box of a pre-wrap paragraph with 1.35 leading
   raises that line by some 26px.

   Run: node --test --experimental-strip-types tests/unit/thumbs-are-not-in-the-sentence.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const CHAT = readFileSync(
  new URL("../../src/frontend/components/HomeChatbot.tsx", import.meta.url), "utf8");
const CSS = readFileSync(
  new URL("../../src/frontend/app/globals.css", import.meta.url), "utf8");

describe("the vote control sits beside the answer, not inside a line of it", () => {
  test("neither branch is inline-level any more", () => {
    const vote = CHAT.slice(CHAT.indexOf("function ChatbotVote"), CHAT.indexOf("export function HomeChatbot"));
    assert.doesNotMatch(vote, /className="hover-reveal[^"]*" style=\{\{ display: "inline-flex"/,
      "inline-flex puts a 44px box in the text's own line box");
    assert.match(vote, /className="hover-reveal is-answered" style=\{\{ display: "flex", marginTop: 2 \}\}/);
    assert.match(vote, /className="hover-reveal" style=\{\{ display: "flex", gap: 2, marginTop: 0 \}\}/);
  });

  test("the 44px target is NOT what was shrunk - it may never be", () => {
    assert.match(CHAT, /minHeight: 44, minWidth: 44/,
      "NFR 9.6: every interactive control is 44px, and the fix must not buy space from it");
  });

  test("and the forms inside stay inline, so the two thumbs sit side by side", () => {
    const vote = CHAT.slice(CHAT.indexOf("function ChatbotVote"), CHAT.indexOf("export function HomeChatbot"));
    assert.equal((vote.match(/style=\{\{ display: "inline-flex" \}\}/g) ?? []).length, 2,
      "one per form - the row itself is flex, its children are not block");
  });
});

describe("why the space is taken at all", () => {
  test("the control hides with opacity, never display:none", () => {
    assert.match(CSS, /\.hover-reveal:not\(\.is-answered\) \{ opacity: 0; \}/);
    assert.doesNotMatch(CSS, /\.hover-reveal:not\(\.is-answered\) \{ display: none/,
      "leaving the layout would make the answer jump on hover");
  });

  test("the bubble is pre-wrap, which is why an inline box showed up as a gap", () => {
    assert.match(CHAT, /whiteSpace: "pre-wrap"/);
    assert.match(CHAT, /lineHeight: 1\.35/);
  });
});
