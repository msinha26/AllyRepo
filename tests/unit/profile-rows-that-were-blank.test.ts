/* PM 2026-12-30, three asks on the Profile screen:

     1. "Remove the sentence after signout - KYC, how ally reaches.."
     2. "Moved from is not set in profile screen"
     3. "Language is not set in Profile screen"

   2 and 3 are the same bug twice, and it is the one this app keeps
   making: a column WRITTEN and never READ BACK.

     users.arrived_on     -> written by persistProfileAnswerColumns,
                             fetched by nothing. u.arrivedOn was null on
                             any process that had not itself run her
                             onboarding, so the row said "not set yet"
                             about an answer she had given.
     profiles.languages   -> written on every save, and `select=*` has
                             always returned it. It was simply never
                             mapped out of the row, so nothing could read
                             it.

   Exactly the shape of pick_feedback before 2026-12-27.

   A third thing fell out of 3: her answer was "English | Hindi |
   Bhujpuri", and the name-to-code map held twelve languages. Bhojpuri was
   not one, so her third language was dropped in silence.

   Run: node --test --experimental-strip-types tests/unit/profile-rows-that-were-blank.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { LANG, languageLine } from "../../src/frontend/lib/format.ts";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const STORE = read("src/frontend/lib/store.ts");
const PERSIST = read("src/frontend/lib/persist.ts");
const PROFILE = read("src/frontend/app/(app)/profile/page.tsx");

describe("1. the Settings sentence is gone from under Sign out", () => {
  test("the line itself", () => {
    assert.ok(!/KYC, how Ally reaches you, check-in settings/.test(PROFILE));
  });

  test("and Settings is still reachable, so nothing is stranded", () => {
    const home = read("src/frontend/app/(app)/home/page.tsx");
    assert.match(home, /href="\/settings"/);
  });

  test("Sign out itself stays where it is", () => {
    assert.match(PROFILE, /<form action="\/logout" method="post">/);
  });
});

describe("2. the arrival date is read back, not only written", () => {
  test("the users row hands back arrived_on beside city_id", () => {
    assert.match(PERSIST, /select=city_id,arrived_on&id=eq\./);
    assert.match(PERSIST, /arrivedOn: r\.arrived_on != null \? String\(r\.arrived_on\)\.slice\(0, 10\) : null,/);
  });

  test("one select, because this is on the login path", () => {
    const fn = PERSIST.slice(PERSIST.indexOf("export async function fetchUserBasics"));
    assert.equal((fn.slice(0, 900).match(/await sbSelect\(/g) ?? []).length, 1);
  });

  test("hydration puts it back on the user", () => {
    assert.match(STORE, /if \(whoseDate && !whoseDate\.arrivedOn\) whoseDate\.arrivedOn = basics\.arrivedOn;/);
  });

  test("in-process wins - a value this process already has is the newer one", () => {
    assert.match(STORE, /!whoseDate\.arrivedOn/);
    assert.match(STORE, /if \(u && !u\.cityId\) u\.cityId = cityId;/, "the city alongside it is unchanged");
  });

  test("the old city-only reader still works for its other callers", () => {
    assert.match(PERSIST, /export async function fetchUserCityId\(userId: string\): Promise<string \| null> \{\s*\n\s*return \(await fetchUserBasics\(userId\)\)\.cityId;/);
  });
});

describe("3. the languages are read back too", () => {
  test("the profile row maps the column select=* already returned", () => {
    assert.match(PERSIST, /languages: Array<\{ code: string; level: string \}>;/);
    assert.match(PERSIST, /languages: Array\.isArray\(r\.languages\)/);
  });

  test("a malformed entry cannot become a blank language", () => {
    assert.match(PERSIST, /\.filter\(\(x\) => typeof x\?\.code === "string" && x\.code !== ""\)/);
  });

  test("hydration puts them on the user, in-process winning", () => {
    assert.match(STORE, /if \(whose && profileRow\.languages\.length > 0 && whose\.languages\.length === 0\)/);
  });
});

describe("and a language Ally has no code for is still a language", () => {
  test("Bhojpuri - her own answer - now has one, spelled either way", () => {
    assert.match(STORE, /Bhojpuri: "bho", Bhujpuri: "bho"/);
    assert.equal(LANG.bho, "Bhojpuri");
  });

  test("an unlisted language is kept, not discarded", () => {
    assert.match(STORE, /\?\? name\.toLowerCase\(\);/);
    assert.ok(!/if \(code && !u\.languages\.some/.test(STORE),
      "the `if (code && ...)` that dropped anything unmapped is gone");
  });

  test("her three read back as three names", () => {
    assert.equal(
      languageLine([{ code: "en", level: "c" }, { code: "hi", level: "c" }, { code: "bho", level: "c" }]),
      "English, Hindi, Bhojpuri");
  });

  test("an unknown code reads as a word, never as a token", () => {
    assert.equal(languageLine([{ code: "tulu-ish", level: "c" }]), "Tulu-ish");
    assert.equal(languageLine([]), "");
  });

  test("every code the answer map can produce has a display name", () => {
    const map = STORE.slice(STORE.indexOf("const CODE: Record<string, string> = {"));
    const codes = [...map.slice(0, map.indexOf("};")).matchAll(/: "([a-z-]+)"/g)].map((m) => m[1]);
    assert.ok(codes.length >= 25, `only found ${codes.length} codes`);
    for (const c of new Set(codes)) {
      assert.ok(LANG[c], `code "${c}" would be shown to a person as itself`);
    }
  });
});
