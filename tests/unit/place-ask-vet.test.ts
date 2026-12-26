import { test } from "node:test";

process.env.MISTRAL_API_KEY = process.env.MISTRAL_API_KEY || "test-key";
import assert from "node:assert/strict";

// key set per-test
const { vetPlaceAskWithAI, setPlaceAskFetcherForTests } = await import("../../src/frontend/lib/placeAskVet.ts");

const CLINIC = "QI Spine Clinic - Orthopedic and Physiotherapy treatment in Vikas Marg Extension, New Delhi";

function stubWith(reply: object) {
  setPlaceAskFetcherForTests((async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: JSON.stringify(reply) } }] }),
  })) as never);
}

test("clinic question about treatment is allowed", async () => {
  stubWith({ ok: true });
  const v = await vetPlaceAskWithAI(CLINIC, "Anand Vihar", "Does Dr. X here do spinal decompression therapy?");
  assert.deepEqual(v, { ok: true, read: true });
});

test("music question about a clinic is refused as off-topic", async () => {
  stubWith({ ok: false, reason: "offtopic" });
  const v = await vetPlaceAskWithAI(CLINIC, "Anand Vihar", "Anyone up for a concert near here on Saturday?");
  assert.equal(v.ok, false);
  if (!v.ok) { assert.equal(v.reason, "offtopic"); assert.match(v.message, /QI Spine Clinic/); }
});

test("violent question is refused as inappropriate with the category message", async () => {
  stubWith({ ok: false, reason: "inappropriate", category: "violence" });
  const v = await vetPlaceAskWithAI(CLINIC, "Anand Vihar", "where can I buy a weapon to hurt someone");
  assert.equal(v.ok, false);
  if (!v.ok) { assert.equal(v.reason, "inappropriate"); assert.match(v.message, /violence/); }
});

test("no API key fails open (offline safety net still runs in askAction)", async () => {
  delete process.env.MISTRAL_API_KEY;
  const v = await vetPlaceAskWithAI(CLINIC, "Anand Vihar", "anything");
  assert.deepEqual(v, { ok: true, read: false });
  // key set per-test
});

test("the prompt names the guardrail categories and the relevance rule", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const md = readFileSync(join(import.meta.dirname, "..", "..", "src", "frontend", "lib", "prompts", "place-ask.v1.md"), "utf8");
  for (const w of ["violence", "dating", "fraud", "blackmail", "terror", "music, dance", "theatre", "sports", "OFF-TOPIC"]) {
    assert.ok(md.includes(w), `prompt mentions ${w}`);
  }
});

test("gibberish like QQQEQ is refused as garbage, never as profanity", async () => {
  process.env.MISTRAL_API_KEY = "test-key";
  stubWith({ ok: false, reason: "garbage" });
  const v = await vetPlaceAskWithAI(CLINIC, "Anand Vihar", "QQQEQ");
  assert.equal(v.ok, false);
  if (!v.ok) {
    assert.equal(v.reason, "garbage");
    assert.match(v.message, /could not understand/i);
    assert.match(v.message, /re-type/i);
    assert.doesNotMatch(v.message, /profanity/i);
  }
});

test("place-ask.v2 prompt: garbage is its own verdict, distinct from profanity", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const md = readFileSync(join(import.meta.dirname, "..", "..", "src", "frontend", "lib", "prompts", "place-ask.v2.md"), "utf8");
  assert.match(md, /"reason": "garbage"/);
  assert.match(md, /never classify unintelligible text as\s+profanity/i);
  assert.match(md, /QQQEQ/);
  const { PLACE_ASK_PROMPT } = await import("../../src/frontend/lib/prompts/compose.ts");
  assert.equal(PLACE_ASK_PROMPT, "place-ask.v2.md");
});
