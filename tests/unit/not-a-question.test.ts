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
const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const CHATBOT = readFileSync(new URL("../../src/frontend/lib/chatbot.ts", import.meta.url), "utf8");
const PROMPT = readFileSync(new URL("../../src/frontend/lib/prompts/chatbot-smalltalk.v1.md", import.meta.url), "utf8");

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
  test("a non-question goes to the model, which has the turn before it", () => {
    /* PM 2026-12-30: THE CLIENT NO LONGER PREDICTS THIS REPLY.
       A greeting, an acknowledgement and unreadable input were each
       answered instantly here with the same fixed string the server
       wrote, so the two could not disagree. They are written by the MODEL
       now, with the session in front of it - "OK" after "please re-type
       your question" is agreement, and no fixed string can know that - so
       there is nothing the client could echo without guessing. A guessed
       line that rewrites itself a second later is the exact failure these
       echoes were added to prevent, so they are gone and the question
       echoes on its own until the real reply lands. */
    assert.ok(!/isNonQuestion\(text\)/.test(CHAT));
    assert.match(STORE, /CONVERSATIONAL_VERDICTS\.has\(verdict\.kind\)/);
  });

  test("and the server still decides it before the gibberish gate", () => {
    /* The ORDER that matters was always the server's: "nothing" must be
       read as a non-question before the garbage gate calls it unreadable.
       That order is in vetChatbotQuestion and is untouched; what moved is
       only who writes the sentence afterwards. */
    const i = CHATBOT.indexOf("isNonQuestion(text)");
    const j = CHATBOT.indexOf("asksNothing(text)");
    assert.ok(i !== -1 && j !== -1 && i < j, "the non-question gate runs first");
  });
});
