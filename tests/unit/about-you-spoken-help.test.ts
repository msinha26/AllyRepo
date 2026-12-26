/* PM 2026-12-25: the "Tell me about yourself" instruction is ONE static text,
   shown whether the person types or speaks, in the PM's approved wording
   with the To type / To speak structure. Run: node --test tests/unit/about-you-spoken-help.test.ts */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ABOUT_YOU_HELP, questionByKey } from "../../src/frontend/lib/onboarding.ts";

const at = (...p: string[]) => join(import.meta.dirname, "..", "..", ...p);
const FLOW = readFileSync(at("src", "frontend", "app", "onboarding", "OnboardingFlow.tsx"), "utf8");
const ONB = readFileSync(at("src", "frontend", "lib", "onboarding.ts"), "utf8");
const MIC = readFileSync(at("src", "frontend", "components", "MicButton.tsx"), "utf8");

describe("the about_you instruction is ONE static text, type or speak (PM-approved wording)", () => {
  test("the spoken variant is gone; the flow never switches on spoken", () => {
    assert.ok(!/ABOUT_YOU_HELP_SPOKEN/.test(ONB));
    assert.ok(!/ABOUT_YOU_HELP_SPOKEN/.test(FLOW));
    assert.ok(!/q\.key === "about_you" && spoken/.test(FLOW));
  });

  test("it is the PM's verbatim wording", () => {
    assert.ok(ABOUT_YOU_HELP.startsWith("Answer Ally's questions, one at a time."));
    assert.match(ABOUT_YOU_HELP, /The more accurate and detailed your answers, the better Ally's recommendations\./);
    assert.match(ABOUT_YOU_HELP, /Anything you cover here, Ally won't ask again\./);
    assert.match(ABOUT_YOU_HELP, /To type: Enter your answer, wait about 10 seconds, and the next question appears\./);
    assert.match(ABOUT_YOU_HELP, /To speak:\n1\. Press Speak and answer only the question on screen\.\n2\. Press Stop listening when done\.\n3\. Wait about 10 seconds for the next question, then repeat\./);
    assert.match(ABOUT_YOU_HELP, /Your spoken words appear in the box, so you can review and edit them before pressing Next\./);
  });

  test("the structure renders: the help line uses white-space pre-line", () => {
    assert.match(FLOW, /whiteSpace: "pre-line"/);
  });

  test("the question still uses this text as its help", () => {
    assert.equal(questionByKey("about_you")!.help, ABOUT_YOU_HELP);
  });

  test("every control the text names is a real mic label", () => {
    for (const label of ["Stop listening", "Speak instead"]) {
      assert.ok(MIC.includes(label), `the mic button has no "${label}"`);
    }
  });
});

describe("PM 2026-12-25: the help line matches the app font and the textbox width", () => {
  test("help renders in the app-wide Tinos family, explicitly", () => {
    assert.match(FLOW, /fontFamily: "var\(--font-body\)"/, "help line pins var(--font-body)");
    const css = readFileSync(at("src", "frontend", "app", "globals.css"), "utf8");
    assert.match(css, /--font-body: "Tinos", Georgia, serif;/);
  });
  test("help is justified and spans the full card width - the textbox container's width", () => {
    assert.match(FLOW, /textAlign: "justify", width: "100%"/);
    /* the textbox container below is the same full-width wrapper */
    assert.match(FLOW, /<div style=\{\{ position: "relative", width: "100%" \}\}>/);
  });
});

test("PM 2026-12-26: every onboarding help line is justified (all three render paths)", () => {
  const src = FLOW;
  const paths = src.match(/textAlign: "justify"/g) ?? [];
  assert.ok(paths.length >= 3, `expected >=3 justified help paths, found ${paths.length}`);
  /* the privateNote pill branch specifically - the long about-you instruction */
  const branch = src.slice(src.indexOf("q.privateNote ?"));
  assert.match(branch.slice(0, 600), /textAlign: "justify"/, "the privateNote pill is justified too");
});

test("PM 2026-12-26: the about-you help never hardcodes a question count (17 chips are offered, old text said 16)", async () => {
  const { ABOUT_YOU_HELP, aboutYouChipsInOrder } = await import("../../src/frontend/lib/onboarding.ts");
  assert.ok(!/\b\d+\s+short sentences/i.test(ABOUT_YOU_HELP), "no hardcoded count in the help text");
  assert.equal(aboutYouChipsInOrder().length, 17, "the guided round offers 17 starters");
});
