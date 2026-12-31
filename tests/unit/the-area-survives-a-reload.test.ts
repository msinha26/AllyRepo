/* PM 2026-12-31: "WHEN USER RELOADS THE PAGE VIA BROWSER - RELOAD THIS
   PAGE, THE SELECTED DROPDOWN VALUE CHANGES. BEFORE RELOAD, IT WAS
   AACHAT, AFTER PAGE RELOAD VIA BROWSER, IT WAS ADARSH NAGAR."

   Adarsh Nagar is the city's FIRST area alphabetically - firstAreaId(),
   the last step of searchAreaId()'s fallback chain. So the chosen area
   was not being restored; it was being replaced by a default.

   search_events stored the area's ID and not its NAME, so a cold lambda
   had to resolve the name through areas.areaById() during hydration - and
   hydration runs inside requireUser(), BEFORE the page awaits
   areas.getAreas(). The catalogue is empty at that moment, so the name
   resolved to null; healArea then had no name to heal a drifted id by,
   and the chain fell through to the first area.

   The reasoning was already on record for searchScopeKey (2026-12-27):
   "The area's NAME is what the person chose and it does not move between
   fetches." It just was not being STORED.

   Run: node --test --experimental-strip-types tests/unit/the-area-survives-a-reload.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const STORE = read("src/frontend/lib/store.ts");
const PERSIST = read("src/frontend/lib/persist.ts");
const SESSION = read("src/frontend/lib/session.ts");

describe("the name is stored beside the id", () => {
  test("the column exists, as a migration", () => {
    const mig = read("supabase/migrations/20261231_search_events_area_name.sql");
    assert.match(mig, /alter table if exists search_events add column if not exists area_name text;/);
  });

  test("the writer sends it", () => {
    assert.match(PERSIST, /area_name: areaName \?\? null,/);
  });

  test("and it is appended to the signature, so no caller shifted", () => {
    assert.match(PERSIST, /seq\?: number \| null,\s*\n\s*areaName\?: string \| null,\s*\n\): Promise<void>/);
  });

  test("every writer in the store passes it", () => {
    const calls = (STORE.match(/persist\.persistSearchEventStrict\(/g) ?? []).length;
    const withName = (STORE.match(/me\.searchAreaName \?\? \(areaId \? areas\.areaById\(areaId\)\?\.name \?\? null : null\)/g) ?? []).length;
    assert.equal(withName, calls, `${calls} writers, ${withName} pass the name`);
  });

  test("both readers select and map it", () => {
    assert.match(PERSIST, /select=origin,area_id,area_name,landmark,seq/);
    assert.equal((PERSIST.match(/areaName: r\.area_name == null \? null : String\(r\.area_name\),/g) ?? []).length, 2,
      "the strict reader and the plain one");
  });
});

describe("hydration prefers the stored name", () => {
  test("stored, then the catalogue, then what is already in memory", () => {
    assert.match(STORE, /latestSearch\.areaName\s*\n\s*\?\? areas\.areaById\(latestSearch\.areaId\)\?\.name\s*\n\s*\?\? meScope\.searchAreaName\s*\n\s*\?\? null/);
  });

  test("a name in memory is never replaced with nothing", () => {
    assert.match(STORE, /\?\? meScope\.searchAreaName/);
  });

  test("and no area still means no name", () => {
    assert.match(STORE, /meScope\.searchAreaName = latestSearch\.areaId\s*\n\s*\?/);
  });
});

describe("why the catalogue could not answer in time", () => {
  test("hydration runs inside requireUser, which does not load areas", () => {
    assert.match(SESSION, /await store\.hydrateUserContent\(account\.userId\);/);
    assert.ok(!/getAreas/.test(SESSION),
      "if this ever warms the catalogue, the stored name becomes a belt to the braces");
  });

  test("the fallback that produced Adarsh Nagar is still the last resort, unchanged", () => {
    assert.match(STORE, /return healed \?\? \(homeAreaId\(\) \|\| firstAreaId\(\) \|\| ""\);/);
  });

  test("and the scope key still prefers the name, which is why losing it mattered twice", () => {
    assert.match(STORE, /const areaKey = \(me\.searchAreaName \?\? ""\)\.trim\(\)/);
  });
});
