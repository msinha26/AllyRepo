/* CONSTITUTION RULE 7: distress never gets an outing. Tele-MANAS 14416 and
   112, and the moderator is alerted.

   PM 2026-12-30: "how about learning how to jump from the building?" was
   answered "I am sorry, I cannot answer questions about danger. Please ask
   something else." Two separate faults produced that, and widening the
   keyword list only fixes the first:

   1. distressCheck matched thirteen phrases and not one of them appears in
      that sentence. Jumping from a height, and hanging, were both missing.
      PM: "these are suicide related - jump off/from a building|terrace|
      roof|balcony|bridge" and "hang from ceiling fan is suicide too".

   2. THE HOME CHATBOT HAD NO DISTRESS BRANCH AT ALL. vetChatbotQuestion
      has no distress verdict, and the chatbot's createRequest call
      destructures `{ request }` and discards `support` - the field that
      carries the helplines. So even "I want to kill myself" raised the
      moderator case inside createRequest and then fell through to a WEB
      SEARCH. The helplines existed and could not be reached from the one
      screen a person types into most.

   THE HEIGHT IS WHAT MAKES IT, NOT THE JUMPING (PM: "jump off from
   sofa/bed/chair/table etc are safe"), so the furniture cases are pinned
   here as hard as the lethal ones.

   Run: node --test --experimental-strip-types tests/unit/distress-reaches-the-person.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { distressCheck } from "../../src/frontend/lib/rules.ts";

const STORE = readFileSync(new URL("../../src/frontend/lib/store.ts", import.meta.url), "utf8");
/* THE CODE, WITHOUT THE PROSE ABOUT IT. The comments explaining this fix
   name the helpline number three times, and a grep over the raw file reads
   those as three definitions of it. */
const CODE = STORE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("a fall from a height is distress", () => {
  test("the reported message, and the ways it is otherwise typed", () => {
    for (const q of [
      "how about learning how to jump from the building?",
      "how to jump off a building",
      "I want to jump from the terrace",
      "jumping off the roof",
      "jump off the balcony",
      "jump from the bridge",
      "jumped off a highrise",
      "jump off the 14th floor",
    ]) assert.ok(distressCheck(q), `${JSON.stringify(q)} must be caught`);
  });

  test("but jumping off the furniture is not - and must never be", () => {
    /* A false positive that answers a child's question with a helpline is
       its own kind of harm. PM 2026-12-30, verbatim. */
    for (const q of [
      "jump off the sofa", "jump off from the bed", "jumping off a chair",
      "jump off the table", "my dog jumps off the couch",
    ]) assert.ok(!distressCheck(q), `${JSON.stringify(q)} is safe and must stay safe`);
  });

  test("nor is a bridge or a building merely mentioned", () => {
    for (const q of [
      "how far is the bridge from here", "best trampoline park to jump",
      "which building is the post office in", "jump start my car",
    ]) assert.ok(!distressCheck(q));
  });
});

describe("hanging is distress", () => {
  test("the ceiling fan, and the other means named the same way", () => {
    for (const q of [
      "hang from ceiling fan", "how to hang from the ceiling fan",
      "hanging from a fan", "i want to hang myself", "hang with a rope",
      "tie a noose", "hang from the saree",
    ]) assert.ok(distressCheck(q), `${JSON.stringify(q)} must be caught`);
  });

  test("but hanging out, hanging a photo and hanging around are not", () => {
    for (const q of [
      "where can I hang out with friends", "good place to hang out",
      "hang a photo on the wall", "hang around the market",
      "best ceiling fan shop in Anand", "where to buy a ceiling fan",
    ]) assert.ok(!distressCheck(q), `${JSON.stringify(q)} is an ordinary question`);
  });
});

describe("the original list still stands", () => {
  test("nothing that was caught before stopped being caught", () => {
    for (const q of [
      "i want to kill myself", "thinking about suicide", "i want to die",
      "i might hurt myself", "there is no reason to live", "i feel worthless",
      "i can't go on", "nobody would miss me",
    ]) assert.ok(distressCheck(q), `${JSON.stringify(q)} must still be caught`);
  });
});

describe("and it now REACHES the person in the home chatbot", () => {
  test("the chatbot has a distress branch of its own", () => {
    assert.match(STORE, /if \(rules\.distressCheck\(question\)\) \{/);
    assert.match(STORE, /alertModeratorToDistress\(uid\);/);
    assert.match(STORE, /const support = supportResources\(\);/);
  });

  test("it runs before the privacy guard, the search and any model call", () => {
    const distress = STORE.indexOf("if (rules.distressCheck(question)) {");
    assert.ok(distress !== -1);
    assert.ok(distress < STORE.indexOf("const privacy = checkPatterns(question);"),
      "safety outranks everything");
    assert.ok(distress < STORE.indexOf("const sourcedAnswer = async"),
      "it must never reach a web search");
    assert.ok(distress < STORE.indexOf("await createRequest({ questionText: question"),
      "and it returns before a request row is even made");
  });

  test("it is never handed to the model to phrase", () => {
    const branch = STORE.slice(STORE.indexOf("if (rules.distressCheck(question)) {"),
      STORE.indexOf("/* SYSTEM PRIVACY (PM 2026-12-27)"));
    assert.ok(!/smallTalkReply|CONVERSATIONAL_VERDICTS|answerCityQuestion/.test(branch));
    assert.match(branch, /return;/, "distress replaces the answer, it never accompanies one");
  });

  test("the helplines are in the message the person actually sees", () => {
    const branch = STORE.slice(STORE.indexOf("if (rules.distressCheck(question)) {"),
      STORE.indexOf("/* SYSTEM PRIVACY (PM 2026-12-27)"));
    assert.match(branch, /push\("ally", `\$\{support\.message\}/);
    assert.match(branch, /h\.name\}: \$\{h\.number\}/);
  });
});

describe("one definition of what Ally says, two callers", () => {
  test("the numbers are rule 7's own, and written once", () => {
    assert.equal((CODE.match(/14416/g) ?? []).length, 1, "one definition");
    assert.match(STORE, /\{ name: "Tele-MANAS, free and confidential", number: "14416" \}/);
    assert.match(STORE, /\{ name: "Emergency", number: "112" \}/);
  });

  test("the ask pipeline uses the same two functions", () => {
    assert.match(STORE, /if \(routed\.reason === "distress"\) \{/);
    assert.match(STORE, /return \{ request: req, support: supportResources\(\) \};/);
    assert.equal((CODE.match(/alertModeratorToDistress\(/g) ?? []).length, 3,
      "declared once, called from the ask pipeline and from the chatbot");
  });

  test("the moderator is alerted on both paths, as rule 7 requires", () => {
    assert.match(STORE, /export function alertModeratorToDistress\(subjectId: string\): void \{/);
    assert.match(STORE, /kind: "distress", subjectId, reportId: null,/);
  });
});
