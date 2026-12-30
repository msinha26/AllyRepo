/* PM 2026-12-30: "Area pin for the housing / ask locals questions are not
   visible anymore" - and every card on that screen read "Posted to locals
   in your city" instead of "Posted to locals of Bakrol".

   Both come from ONE failed lookup. myQuestions() turns a request's
   stored area_id into a name with areas.areaById, which reads
   areasSnapshot() - a PER-PROCESS cache that only getAreas() ever fills.
   Eight server pages warmed it first; /chats did not. So on any lambda
   that had not already served one of those eight, the snapshot was empty,
   every id missed, and the area disappeared.

   It reads as intermittent because a warm lambda has them - the pins came
   back on their own between two screenshots the same day, which is what
   confirmed the diagnosis.

   requireUser() sets the active CITY but never fetches its areas, so it
   is not enough on its own, and THE AREA NAME IS PERSISTED NOWHERE - only
   area_id - so the catalogue is the only thing that can resolve it.

   The same family as the Ras->Kavitha area, the chat history after
   Dismiss, and the vanishing exchange: one lambda's in-process memory
   read as a fact about the account.

   Run: node --test --experimental-strip-types tests/unit/an-area-needs-its-catalogue.test.ts */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";

const APP = new URL("../../src/frontend/app/", import.meta.url).pathname;

/** Every page.tsx under app/, recursively. */
function pages(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) pages(p, out);
    else if (e.name === "page.tsx") out.push(p);
  }
  return out;
}

/* What it means to resolve an area id into something a person reads. A
   page doing any of these needs the catalogue loaded first. */
const RESOLVES_AN_AREA = /\bareaById\b|\bareasSnapshot\b|\bareaName\b|\bmyQuestions\b|\bhomeAreaName\b/;

describe("a page that names an area loads the catalogue first", () => {
  const all = pages(APP);

  test("there are pages to check at all", () => {
    assert.ok(all.length > 15, `found only ${all.length} pages - the walk is wrong`);
  });

  test("EVERY one of them awaits getAreas", () => {
    const missing: string[] = [];
    for (const p of all) {
      const src = readFileSync(p, "utf8");
      if (!RESOLVES_AN_AREA.test(src)) continue;
      if (!/getAreas\(/.test(src)) missing.push(p.slice(APP.length));
    }
    assert.deepEqual(missing, [],
      "these pages turn an area id into a name without loading the catalogue, "
      + "so on a cold lambda the area silently disappears");
  });

  test("the Queries screen in particular - the reported one", () => {
    const src = readFileSync(join(APP, "(app)/chats/page.tsx"), "utf8");
    assert.match(src, /await areas\.getAreas\(\);/);
    const warm = src.indexOf("await areas.getAreas()");
    /* The CALL, not the comment above it that names the function. */
    const read = src.indexOf("const questions = myQuestions();");
    assert.ok(warm !== -1 && read !== -1 && warm < read,
      "the catalogue must be loaded BEFORE the questions are read");
  });

  test("and the confirmation screen shown right after asking", () => {
    const src = readFileSync(join(APP, "(app)/ask/sent/page.tsx"), "utf8");
    assert.match(src, /await areas\.getAreas\(\);/);
    const warm = src.indexOf("await areas.getAreas()");
    assert.ok(warm !== -1 && warm < src.indexOf("areas.areaById("));
  });
});

describe("why requireUser is not enough on its own", () => {
  test("it sets the city; it does not fetch that city's areas", () => {
    const session = readFileSync(
      new URL("../../src/frontend/lib/session.ts", import.meta.url), "utf8");
    assert.match(session, /store\.setActingUser\(account\.userId\);/);
    assert.ok(!/getAreas/.test(session),
      "if this ever starts warming the catalogue, the per-page awaits can go");
  });

  test("and the snapshot really is per-process, which is the whole bug", () => {
    const areas = readFileSync(
      new URL("../../src/frontend/lib/areas.ts", import.meta.url), "utf8");
    assert.match(areas, /return activeCityKnown \? \(cacheMap\(\)\.get\(activeCityId\)\?\.list \?\? \[\]\) : \[\];/);
  });
});
