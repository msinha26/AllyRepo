/* PM 2026-12-29: "Username is not mentioned in the response... at the start
   of the session, whenever there's a question, there should be a hi and
   then the username. That way, whenever any session starts, user knows that
   he is being acknowledged and his name is known."

   The MODEL already did this - chatbot-city-answer.v11 instruction 0 opens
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
  new URL("../../src/frontend/lib/prompts/chatbot-city-answer.v11.md", import.meta.url), "utf8");

describe("the first Ally line of a session says the person's name", () => {
  test("whoever writes it", () => {
    assert.match(STORE, /const greetedOnce = s\.messages\.some\(\(m\) => m\.role === "ally"\);/);
    assert.match(STORE, /!greetedOnce && firstName \? `Hi \$\{firstName\}\. \$\{text\}` : text/);
  });

  test("every code-written reply is covered, not just one", () => {
    for (const f of [/push\("ally", greeted\(verdict\.message\)\);/,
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

  test("and the prompt follows the same rule for the answers it writes", () => {
    assert.match(PROMPT, /In every LATER turn of the\s*\n\s*session, never repeat the name greeting/);
  });
});

describe("the optimistic refusal greets identically", () => {
  test("so the line does not rewrite itself when the server reply lands", () => {
    assert.match(CHAT, /!current\.some\(\(m\) => m\.role === "ally"\) && firstName/);
    assert.match(CHAT, /\$\{greet\}\$\{COULD_NOT_UNDERSTAND\}/);
  });

  test("Home hands it the same first name the server uses", () => {
    assert.match(PAGE, /firstName=\{\(currentUser\(\)\.displayName \?\? ""\)\.trim\(\)\.split\(\/\\s\+\/\)\[0\] \?\? ""\}/);
  });

  test("a person with no name set is never greeted 'Hi .'", () => {
    assert.match(STORE, /&& firstName \?/, "an empty first name falls back to the plain text");
    assert.match(CHAT, /&& firstName\s*\n?\s*\? `Hi \$\{firstName\}\. ` : ""/);
  });
});
