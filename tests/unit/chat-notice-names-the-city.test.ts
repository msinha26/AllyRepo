/* PM 2026-12-29: "update the message: You can ask questions pertaining to
   Gujarat here. TO -> You can ask questions pertaining to {settle in city}
   here."

   The notice named the STATE (2026-12-28). The gate underneath it refuses
   anything outside the CITY - "I am sorry. I can respond to questions
   pertaining to {city} only." So the notice promised a wider scope than the
   code allows: someone could be invited to ask about Gujarat and then
   refused for asking about Gujarat.

   Run: node --test --experimental-strip-types tests/unit/chat-notice-names-the-city.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { chatNotice } from "../../src/frontend/lib/chatbot.ts";

const PAGE = readFileSync(
  new URL("../../src/frontend/app/(app)/home/page.tsx", import.meta.url), "utf8");

describe("the notice names the settle-in city", () => {
  test("Home hands the chatbot the city, not the state it sits in", () => {
    assert.match(PAGE, /scope=\{cityName\}/);
    assert.doesNotMatch(PAGE, /scope=\{cityById\([^)]*\)\?\.state/,
      "the state would promise a scope the gate refuses");
  });

  test("and cityName is the person's own city", () => {
    assert.match(PAGE,
      /const cityName = cityById\(currentUser\(\)\.cityId \?\? ""\)\?\.name \?\? "your city";/);
  });

  test("the sentence reads as the PM wrote it", () => {
    assert.match(chatNotice("Anand"), /^You can ask questions pertaining to Anand here\. /);
  });

  test("the notice and the refusal now name the same place", () => {
    /* The whole point: invite and refusal must agree. */
    const CHATBOT = readFileSync(
      new URL("../../src/frontend/lib/chatbot.ts", import.meta.url), "utf8");
    assert.match(CHATBOT, /pertaining to \$\{city\} only|pertaining to \{city\} only/,
      "the gate refuses by CITY");
  });

  test("an empty place drops the sentence rather than naming nothing", () => {
    const out = chatNotice("");
    assert.doesNotMatch(out, /pertaining to/);
    assert.match(out, /Please keep it courteous/, "the courtesy and ID wording always stays");
  });
});
