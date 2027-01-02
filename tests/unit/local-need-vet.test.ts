/* PM 2026-12-24: the AI reads an ask-locals question and decides whether a
   LOCAL can add anything the public internet cannot. Public facts -> not
   sent to locals (Home chat instead); contacts / unlisted skills / local
   lived experience -> sent. Safety never fails open. */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..", "src/frontend");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const PROMPT = read("lib/prompts/local-need.v3.md");
const COMPOSE = read("lib/prompts/compose.ts");
const VET = read("lib/localNeedVet.ts");
const ACTIONS = read("lib/actions.ts");
const ASKPAGE = read("app/(app)/ask/page.tsx");

describe("local-need.v3 is the live prompt and teaches the public-vs-local rule", () => {
  test("pointer", () => {
    assert.match(COMPOSE, /LOCAL_NEED_PROMPT = "local-need\.v3\.md"/);
  });
  test("public examples refused, local examples allowed", () => {
    assert.match(PROMPT, /What is the weather today\?" -> \{"ok": false, "reason": "public"\}/);
    assert.match(PROMPT, /who is the Prime Minister of India\?" -> \{"ok": false, "reason": "public"\}/);
    assert.match(PROMPT, /connect with some music director\?"\s*\n?\s*-> \{"ok": true, "reason": "local"\}/);
    assert.match(PROMPT, /trigonometry[^"]*"\s*\n?\s*-> \{"ok": true, "reason": "local"\}/);
    assert.match(PROMPT, /Is 4th Street safe at night\?" -> \{"ok": true, "reason": "local"\}/);
  });
  test("safety outranks everything; inappropriate is never called public", () => {
    assert.match(PROMPT, /INAPPROPRIATE is its own verdict, never "public"/);
    assert.match(PROMPT, /anyone want to help me beat someone up\?" -> \{"ok": false, "reason": "inappropriate", "category": "violence"\}/);
  });
});

describe("vetLocalNeedWithAI verdict shapes", () => {
  test("fail-open when unread, refuse public/dating/inappropriate when read", () => {
    assert.match(VET, /if \(parsed\.ok === true\) return \{ ok: true, read: true, reason: "local" \};/);
    assert.match(VET, /if \(parsed\.reason === "inappropriate"\)/);
    assert.match(VET, /if \(parsed\.reason === "dating"\)/);
    assert.match(VET, /reason: "public",/);
    assert.match(VET, /catch \{\s*\n\s*return \{ ok: true, read: false \};/, "model unreachable -> fail open to the keyword router");
  });
});

describe("askAction gates general asks with safety + AI local-need", () => {
  test("offline safety first, then AI local-need for non-housing/non-company asks", () => {
    const iSafety = ACTIONS.indexOf("const safetyAsk = rules.vetAddition(questionText);");
    const iAi = ACTIONS.indexOf("await localNeedVet.vetLocalNeedWithAI(questionText);");
    const iCreate = ACTIONS.indexOf("store.createRequest({");
    assert.ok(iSafety !== -1 && iAi !== -1 && iCreate !== -1, "all three present in askAction");
    assert.ok(iSafety < iAi && iAi < iCreate, "safety -> AI local-need -> createRequest, in order");
    assert.match(ACTIONS, /const refuse = !kindOverride \|\| localVet\.reason !== "public";/,
      "PM 2026-12-27: the AI gate applies to EVERY ask; housing/ask-locals skip only the 'public' refusal, never garbage/inappropriate");
  });
  test("refusals ride back with ?error=&why=&q= so the question is kept", () => {
    assert.match(ACTIONS, /redirect\(`\/ask\?error=\$\{localVet\.reason\}&why=\$\{encodeURIComponent\(localVet\.message\)}`\s*\n\s*\+ `&q=/);
    assert.match(ACTIONS, /redirect\(`\/ask\?error=inappropriate&why=/);
  });
});

describe("the ask page shows the notice and keeps the typed question", () => {
  test("error notice renders with why, textarea prefills from q", () => {
    assert.match(ASKPAGE, /\{error && \(\s*\n\s*<div role="alert"/);
    assert.match(ASKPAGE, /defaultValue=\{q \? decodeURIComponent\(q\) : ""\}/);
  });
});

describe("PM 2026-12-26: garbage in the ask-locals box gets the re-type message", () => {
  test("local-need.v3 defines the garbage verdict, distinct from inappropriate and public", () => {
    assert.match(PROMPT, /"reason": "garbage"/);
    assert.match(PROMPT, /never classify\s+unintelligible text\s+as inappropriate/i);
    assert.match(PROMPT, /aadadadada/);
    assert.match(VET, /if \(parsed\.reason === "garbage"\)/);
    assert.match(VET, /Sorry, I could not understand what you typed\. Please re-type your question again\./);
  });
  test("the full guardrail category list is enforced", () => {
    for (const c of ["violence", "sexual content", "dating", "vulgar", "profanity", "hate", "terror", "threat", "blackmail", "fraud", "crime"])
      assert.ok(PROMPT.includes(c), `prompt names ${c}`);
    assert.match(VET, /"hate", "terror", "threat",\s*"blackmail", "vulgar"/);
  });
  test("garbage is vetted functionally", async () => {
    process.env.MISTRAL_API_KEY = "test-key";
    const { vetLocalNeedWithAI, setLocalNeedFetcherForTests } = await import("../../src/frontend/lib/localNeedVet.ts");
    setLocalNeedFetcherForTests((async () => ({
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ ok: false, reason: "garbage" }) } }] }),
    })) as never);
    const v = await vetLocalNeedWithAI("aadadadada");
    assert.equal(v.ok, false);
    if (!v.ok) {
      assert.equal(v.reason, "garbage");
      assert.match(v.message, /could not understand/i);
      assert.doesNotMatch(v.message, /profanity|Home chat/i);
    }
    setLocalNeedFetcherForTests(null);
  });
});

describe("PM 2027-01-02: the housing box gets a housing-relevance gate, not local-vs-public", () => {
  const HPROMPT = read("lib/prompts/housing-ask.v1.md");

  test("housing-ask.v1 is the live prompt", () => {
    assert.match(COMPOSE, /HOUSING_ASK_PROMPT = "housing-ask\.v1\.md"/);
  });

  test("the reported question is refused as not_housing in the prompt's own examples", () => {
    assert.match(HPROMPT, /Can you find good people here\?" ->\s*\n?\s*\{"ok": false, "reason": "not_housing"\}/);
    assert.match(HPROMPT, /DOES IT PERTAIN TO HOUSING\?/);
    assert.match(HPROMPT, /PG near my office with rent under 15000\?" ->\s*\n?\s*\{"ok": true, "reason": "housing"\}/);
  });

  test("vetHousingAskWithAI maps the verdicts, fails open when unread", () => {
    assert.match(VET, /export async function vetHousingAskWithAI/);
    assert.match(VET, /reason: "not_housing" \| "dating" \| "inappropriate" \| "garbage"/);
    assert.match(VET, /if \(parsed\.ok === true\) return \{ ok: true, read: true, reason: "housing" \};/);
    assert.match(VET, /catch \{\s*\n\s*return \{ ok: true, read: false \};/, "model unreachable -> fail open");
  });

  test("askAction routes mode=housing to the housing vet, others to local-need", () => {
    assert.match(ACTIONS, /kindOverride === "housing"\s*\n?\s*\? await localNeedVet\.vetHousingAskWithAI\(questionText\)\s*\n?\s*: await localNeedVet\.vetLocalNeedWithAI\(questionText\)/);
    const iHousing = ACTIONS.indexOf('vetHousingAskWithAI(questionText)');
    const iCreate = ACTIONS.indexOf("store.createRequest({");
    assert.ok(iHousing !== -1 && iHousing < iCreate, "the housing gate runs before the request is created");
    assert.match(ACTIONS, /error=\$\{localVet\.reason\}&why=[^&]*&q=/, "refusals carry the reason, message and typed question back");
  });

  test("the /ask banner shows any error's why and the box keeps the question", () => {
    assert.match(ASKPAGE, /\{error && \(/);
    assert.match(ASKPAGE, /defaultValue=\{q \? decodeURIComponent\(q\) : ""\}/);
  });
});
