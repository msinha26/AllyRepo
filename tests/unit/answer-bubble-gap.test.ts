/* PM 2026-12-28, the SECOND report of this: "Visible gap between the 2nd
   last and last line. Gap looks odd and should not exist."

   The bubble renders with white-space: pre-wrap, so every newline the
   model emits is a real break and every blank line is a real gap.

   The first fix collapsed /\n{2,}/ - which only catches CONSECUTIVE
   newlines. Her answer broke after "...through Find Company in the", and
   what sat between was a line holding a SPACE. That is not two newlines
   in a row, so it survived and drew the gap again.

   Run: node --test --experimental-strip-types tests/unit/answer-bubble-gap.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { tidyAnswerText } from "../../src/frontend/lib/chatbot.ts";

const TAIL = "ask locals directly through Find Company in the";

describe("THE REPORTED ANSWER", () => {
  test("a whitespace-only line leaves no gap", () => {
    assert.equal(tidyAnswerText(`${TAIL}\n   \nQueries tab.`),
      `${TAIL} Queries tab.`);
  });

  test("and the sentence is not left broken mid-phrase", () => {
    /* "...Find Company in the" / "Queries tab." is the model wrapping,
       not a new thought. */
    const out = tidyAnswerText(`${TAIL}\nQueries tab.`);
    assert.ok(!out.includes("\n"), "a run-on line is joined, not broken");
    assert.match(out, /in the Queries tab\./);
  });
});

describe("every shape of blank line the first fix missed", () => {
  for (const [name, raw] of Object.entries({
    "two newlines": "in the\n\nQueries tab.",
    "a line of spaces": "in the\n   \nQueries tab.",
    "a line of tabs": "in the\n\t\nQueries tab.",
    "trailing space then blank": "in the   \n \nQueries tab.",
    "CRLF": "in the\r\n\r\nQueries tab.",
    "bare CR": "in the\r\rQueries tab.",
    "three blank lines": "in the\n\n\n\nQueries tab.",
  })) {
    test(name, () => {
      const out = tidyAnswerText(raw);
      assert.ok(!/\n\s*\n/.test(out), `a gap survived: ${JSON.stringify(out)}`);
      assert.equal(out, "in the Queries tab.");
    });
  }
});

describe("what must still break", () => {
  test("a real sentence boundary keeps its line", () => {
    assert.equal(
      tidyAnswerText("Amul Dairy runs tours.\nCheck the timings first."),
      "Amul Dairy runs tours.\nCheck the timings first.");
  });

  test("A LIST IS NOT FOLDED INTO A PARAGRAPH", () => {
    assert.equal(
      tidyAnswerText("Try these:\n- Amul Dairy\n- Town Hall\n- the lake"),
      "Try these:\n- Amul Dairy\n- Town Hall\n- the lake");
  });

  test("numbered and bulleted markers both count", () => {
    assert.match(tidyAnswerText("Options:\n1. one\n2. two"), /\n1\. one\n2\. two/);
    assert.match(tidyAnswerText("Options:\n• one\n• two"), /\n• one\n• two/);
  });

  test("a question mark or ellipsis ends a line too", () => {
    assert.match(tidyAnswerText("Did you mean Anand?\nI can check."), /\?\nI can check\./);
    assert.match(tidyAnswerText("One moment…\nHere it is."), /…\nHere it is\./);
  });
});

describe("nothing is left dangling", () => {
  test("no leading or trailing whitespace reaches the bubble", () => {
    assert.equal(tidyAnswerText("\n\n  Hello there.  \n\n"), "Hello there.");
  });

  test("an empty answer stays empty rather than becoming a stray space", () => {
    assert.equal(tidyAnswerText("   \n \n "), "");
    assert.equal(tidyAnswerText(""), "");
  });
});

describe("the bubble actually uses it", () => {
  test("HomeChatbot renders through the helper, not its own regex", () => {
    const SRC = readFileSync(
      new URL("../../src/frontend/components/HomeChatbot.tsx", import.meta.url), "utf8");
    assert.match(SRC, /\{tidyAnswerText\(m\.text\)\}/);
    assert.ok(!/replace\(\/\\n\{2,\}\/g/.test(SRC),
      "the inline collapse that missed a line of spaces must be gone");
  });
});
