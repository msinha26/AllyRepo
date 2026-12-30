/* PM 2026-12-29, two reports.

   "AI chatbot said it didn't understand the 'hey' salutation user typed."
   Because "hi", "hey" and "hello" were in the PLACEHOLDERS list - the
   same bucket as "asdf" - so a greeting met "Sorry, I could not
   understand what you typed", which is the rudest thing Ally says.

   "User's first name is Meha. Yet, user was addressed as 'Anand' and
   'Aashi'." The model was asked to open with the person's first name. It
   used the CITY, named two lines below in the same profile block, and
   then invented one. The code-written greeting in the very same
   screenshot said "Hi Meha" correctly - because code reads the profile
   and a model composes.

   Run: node --test --experimental-strip-types tests/unit/greeting-and-the-name.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { isGreetingOnly, greetingReply, asksNothing } from "../../src/frontend/lib/chatbot.ts";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const CHAT = readFileSync(
  new URL("../../src/frontend/components/HomeChatbot.tsx", import.meta.url), "utf8");
const P = readFileSync(
  new URL("../../src/frontend/lib/prompts/chatbot-city-answer.v18.md", import.meta.url), "utf8");
const COMPOSE = readFileSync(
  new URL("../../src/frontend/lib/prompts/compose.ts", import.meta.url), "utf8");

describe("a greeting is greeted, not refused", () => {
  test("the reported ones", () => {
    for (const g of ["hi", "hey", "hello", "Hi!", "hey there", "good morning",
                     "namaste", "Hello Ally", "yo"]) {
      assert.ok(isGreetingOnly(g), `${JSON.stringify(g)} is a greeting`);
    }
  });

  test("and they are no longer placeholders", () => {
    for (const g of ["hi", "hey", "hello"]) {
      assert.ok(!asksNothing(g), `${g} must not be read as gibberish`);
    }
    assert.ok(asksNothing("asdfgh"), "real gibberish still is");
    assert.ok(asksNothing("test"), "and so is a placeholder word");
  });

  test("a question is never mistaken for a greeting", () => {
    for (const q of ["hi, where is the nearest cafe?", "good schools near me",
                     "hello world festival", "good", "there"]) {
      assert.ok(!isGreetingOnly(q), `${JSON.stringify(q)} is not just a greeting`);
    }
  });

  test("the reply invites a question about the city, and carries no name", () => {
    assert.equal(greetingReply("Anand"), "How can I help you settle into Anand?");
    assert.doesNotMatch(greetingReply("Anand"), /Hi |Hello/,
      "the name and the hello are prefixed in the store, once");
  });

  test("a greeting goes to the model, and the fixed greeting is the fallback", () => {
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
    assert.match(STORE, /CONVERSATIONAL_VERDICTS\.has\(verdict\.kind\)/);
    assert.match(STORE, /push\("ally", greeted\(verdict\.message, verdict\.kind === "greeting" \? "Hey" : "Hi"\)\);/,
      "the code-written greeting still answers when the model cannot");
  });
});

describe("the name is written by code, never by the model", () => {
  test("the model's answer gets the same prefix every other reply gets", () => {
    assert.match(STORE, /push\("ally", greeted\(sourced\.text\), sourced\.sources, requestId, sourced\.whySuggested\);/);
  });

  test("and the profile no longer hands it the material to get wrong", () => {
    /* Comments stripped: the note explaining the removal names both
       lines in order to explain them, and a grep that reads prose is how
       a verification lies to you. */
    const code = STORE.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(code, /`First name: \$\{me\.displayName\.split/,
      "it picked the city out of this block instead");
    assert.doesNotMatch(code, /First exchange of this session/);
    assert.match(STORE, /`Name: \$\{me\.displayName\}`/,
      "whose profile this is still shapes the answer");
  });

  test("the prompt forbids a salutation outright", () => {
    assert.match(COMPOSE, /CHATBOT_ANSWER_PROMPT = "chatbot-city-answer\.v18\.md"/);
    assert.match(P, /NEVER ADDRESS THE PERSON BY NAME, and never open with a salutation\./);
    assert.doesNotMatch(P, /OPEN the answer with a greeting that uses the person's/);
  });

  test("the greeting prefix is still first-reply-only", () => {
    assert.match(STORE, /const greetedOnce = s\.messages\.some\(\(m\) => m\.role === "ally"\);/);
    assert.match(STORE, /firstName && \(!greetedOnce \|\| opener === "Hey"\) \? `\$\{opener\} \$\{firstName\}\. \$\{text\}` : text/);
  });
});

/* PM 2026-12-30: "When user types hey, hi, hello, I think a bit of
   personalized output by the AI will be more suitable ... Ally can say
   something like hi and then the first name of the user, because now Ally
   has the first name of the user. It will kind of give a personalized
   feel."

   "hey" had come back as a bare "How can I help you settle into Anand?" -
   Ally had already spoken in that session, and the name prefix was
   suppressed after the first reply. A greeting is the one reply that
   should carry the name EVERY time. */
describe("a greeting carries the name, every time", () => {
  const STORE2 = readFileSync(
    new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
  const PROMPT2 = readFileSync(
    new URL("../../src/frontend/lib/prompts/chatbot-smalltalk.v1.md", import.meta.url), "utf8");

  test("the 'Hey' opener is exempt from the once-per-session rule", () => {
    assert.match(STORE2, /firstName && \(!greetedOnce \|\| opener === "Hey"\)/);
  });

  test("and 'Hey' is the opener a greeting gets", () => {
    assert.match(STORE2, /verdict\.kind === "greeting" \? "Hey" : "Hi"/);
  });

  test("every other reply still greets at most once", () => {
    assert.match(STORE2, /!greetedOnce \|\| opener === "Hey"/,
      "a name on every line is a script, not warmth");
    assert.match(PROMPT2, /ON ANY OTHER TURN, DO NOT USE THEIR NAME/);
  });

  test("the model is told to greet by name, from the one field that holds it", () => {
    assert.match(PROMPT2, /GREET THEM BY NAME/);
    assert.match(PROMPT2, /Do\s*\n?\s*this EVERY time they greet you/);
    assert.match(PROMPT2, /USE THE EXACT STRING GIVEN TO YOU AS "Their first name"/);
  });

  test("and the 'Anand' / 'Aashi' failure is named in the prompt so it is not repeated", () => {
    assert.match(PROMPT2, /addressed the person as "Anand" - the CITY/);
    assert.match(PROMPT2, /then as "Aashi", which was\s*\n?\s*invented outright/);
  });
});
