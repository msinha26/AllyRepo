/* PM 2026-12-29: "Username is not mentioned in the response... at the start
   of the session, whenever there's a question, there should be a hi and
   then the username. That way, whenever any session starts, user knows that
   he is being acknowledged and his name is known."

   The MODEL already did this - chatbot-city-answer.v17 instruction 0 opens
   the first answer of a session with "Hi <first name>". But the replies in
   the report were REFUSALS, and those are written in code, never by the
   model: a question Ally cannot read, one about another city, a privacy
   block, the fallback. They never pass through a prompt, so no instruction
   could have reached them.

   Run: node --test --experimental-strip-types tests/unit/chat-greets-by-name.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
const CHAT = readFileSync(
  new URL("../../src/frontend/components/HomeChatbot.tsx", import.meta.url), "utf8");
const PAGE = readFileSync(
  new URL("../../src/frontend/app/(app)/home/page.tsx", import.meta.url), "utf8");
const PROMPT = readFileSync(
  new URL("../../src/frontend/lib/prompts/chatbot-city-answer.v17.md", import.meta.url), "utf8");

describe("the first Ally line of a session says the person's name", () => {
  test("whoever writes it", () => {
    assert.match(STORE, /const greetedOnce = s\.messages\.some\(\(m\) => m\.role === "ally"\);/);
    assert.match(STORE, /firstName && \(!greetedOnce \|\| opener === "Hey"\) \? `\$\{opener\} \$\{firstName\}\. \$\{text\}` : text/);
  });

  test("every code-written reply is covered, not just one", () => {
    for (const f of [/push\("ally", greeted\(verdict\.message, verdict\.kind === "greeting" \? "Hey" : "Hi"\)\);/,
                     /push\("ally", greeted\(replyFor\(privacy, "chatbot"\)!\)\);/,
                     /push\("ally", greeted\(chatbotFallback\)\);/]) {
      assert.match(STORE, f, `${f} must greet`);
    }
  });

  test("the fallback is covered in BOTH places it is pushed", () => {
    assert.equal((STORE.match(/push\("ally", greeted\(chatbotFallback\)\);/g) ?? []).length, 2);
  });

  test("it is the first NAME only - nothing new is asked of anyone", () => {
    assert.match(STORE, /currentUser\(\)\.displayName\.trim\(\)\.split\(\/\\s\+\/\)\[0\]/);
  });
});

describe("later turns do not repeat it", () => {
  test("the condition is 'no Ally message yet', not 'every reply'", () => {
    assert.match(STORE, /const greetedOnce = s\.messages\.some/);
  });

  test("and the prompt is forbidden from writing a name at all", () => {
    /* PM 2026-12-29: the prompt no longer writes ANY name - it addressed
       the person as the city, then invented one - so there is no "later
       turn" rule left for it to follow. The rule lives entirely in code
       now, which is what the assertion above checks. */
    assert.match(PROMPT, /NEVER ADDRESS THE PERSON BY NAME, and never open with a salutation\./);
  });
});

describe("the optimistic refusal greets identically", () => {
  test("the client no longer writes the greeting - the model does", () => {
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
    assert.ok(!/isGreetingOnly\(text\)/.test(CHAT), "no predicted greeting on the client");
    assert.match(CHAT, /return \[\.\.\.current, asked\];/, "the question echoes on its own");
  });

  test("Home hands it the same first name the server uses", () => {
    assert.match(PAGE, /firstName=\{\(currentUser\(\)\.displayName \?\? ""\)\.trim\(\)\.split\(\/\\s\+\/\)\[0\] \?\? ""\}/);
  });

  test("a person with no name set is never greeted 'Hi .'", () => {
    /* The rule still holds, and it still lives in ONE place - greeted()
       on the server, which prefixes the name only when there is one. The
       client used to carry a copy of that condition for its optimistic
       line; with no optimistic line there is no copy to keep in step. */
    assert.match(STORE, /firstName && \(!greetedOnce \|\| opener === "Hey"\) \? `\$\{opener\} \$\{firstName\}\. \$\{text\}` : text/);
  });
});
