/* PM 2026-12-30: the person typed "nothing" and Ally answered with a city
   answer about bicycles, cited to a Reddit thread.

   "nothing" is not a question - it is the opposite of one - and it slipped
   between every gate. Not gibberish, so the garbage gate let it by. Not a
   greeting. And it carries one content word, so the follow-up clarifier
   left it alone too (that one asks only when a message points back and
   says nothing else).

   Correct response, per the PM: "I am sorry, I didn't quite get it.
   Please let me know how I can help you settle [into the city]."

   Run: node --test --experimental-strip-types tests/unit/not-a-question.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import {
  isNonQuestion, nonQuestionReply, vetChatbotQuestion, isGreetingOnly, asksNothing,
} from "../../src/frontend/lib/chatbot.ts";

const CHAT = readFileSync(
  new URL("../../src/frontend/components/HomeChatbot.tsx", import.meta.url), "utf8");

describe("a message that asks nothing is not answered as a question", () => {
  test("the reported one", () => {
    assert.ok(isNonQuestion("nothing"));
    assert.equal(vetChatbotQuestion("nothing", "Anand", []).ok, false);
    assert.equal(vetChatbotQuestion("nothing", "Anand", []).kind, "unclear");
  });

  test("and the others a person actually types", () => {
    for (const q of ["no", "nope", "nah", "no thanks", "idk", "dunno",
                     "whatever", "nvm", "thanks", "cool", "yes"]) {
      assert.ok(isNonQuestion(q), `${JSON.stringify(q)} asks for nothing`);
    }
  });

  test("the reply reopens the door and names the city", () => {
    assert.equal(nonQuestionReply("Anand"),
      "I am sorry, I didn't quite get it. Please let me know how I can help you settle into Anand.");
    assert.equal(nonQuestionReply(""),
      "I am sorry, I didn't quite get it. Please let me know how I can help you settle in.");
  });
});

describe("it cannot swallow a real question", () => {
  test("a question mark is never a non-question", () => {
    assert.ok(!isNonQuestion("anything good nearby?"));
    assert.ok(!isNonQuestion("no idea where to start?"));
  });

  test("and nor is anything with a topic in it", () => {
    for (const q of ["no parking rules in Anand", "anything good to eat here",
                     "yes but where is the station", "something about schools please"]) {
      assert.ok(!isNonQuestion(q), `${JSON.stringify(q)} is a real question`);
    }
  });

  test("the other gates still own what is theirs", () => {
    assert.ok(isGreetingOnly("hey") && !isNonQuestion("hey"), "a greeting is greeted");
    assert.ok(asksNothing("asdfgh") && !isNonQuestion("asdfgh"), "gibberish is gibberish");
  });
});

describe("the client says the same thing", () => {
  test("so the line does not rewrite itself when the server replies", () => {
    assert.match(CHAT, /if \(isNonQuestion\(text\)\) \{/);
    assert.match(CHAT, /\$\{greet\}\$\{nonQuestionReply\(city\)\}/);
  });

  test("and it is decided before the gibberish gate, which would be ruder", () => {
    const i = CHAT.indexOf("if (isNonQuestion(text))");
    const j = CHAT.indexOf("if (asksNothing(text))");
    assert.ok(i !== -1 && j !== -1 && i < j);
  });
});
