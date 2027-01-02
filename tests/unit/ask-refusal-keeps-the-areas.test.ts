/* PM 2026-12-30, two reports on Find a place, with ONE cause.

   1. "In case the user selects more than one area ... the message which
      is shown to the user is that only for one area ... whereas the user
      had selected more than one area."
   2. "when an error message is shown ON THE SCREEN, the area selection
      dropdown vanishes. It should not vanish ... so that the user can
      type in the query again, and maybe if he wants, he can change the
      area and select another area."

   A refused question came back as `?area=<the primary one>`, and the ask
   screen reads ANY `?area=` as "this question is fixed to that one area"
   - a branch written for asking from an area ROW, where there genuinely
   is no choice to make. So the refusal round-trip took that branch: the
   dropdown was replaced by a fixed area, and the copy named one of the
   several areas picked.

   `picked` is a separate parameter on purpose. It means "these were
   selected, put them back", which is not the claim `area` makes, so the
   two cannot be confused again.

   Run: node --test --experimental-strip-types tests/unit/ask-refusal-keeps-the-areas.test.ts */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const PAGE = read("src/frontend/app/(app)/ask/page.tsx");
const ACTIONS = read("src/frontend/lib/actions.ts");
const SELECT = read("src/frontend/components/AreaMultiSelect.tsx");

describe("a refusal carries every picked area back", () => {
  test("all of them, not just the primary one", () => {
    assert.match(ACTIONS, /function pickedBack\(areaIds: string\[\], areaId: string \| undefined\): string \{/);
    assert.match(ACTIONS, /const all = areaIds\.length > 0 \? areaIds : areaId \? \[areaId\] : \[\];/);
    assert.match(ACTIONS, /`picked=\$\{encodeURIComponent\(all\.join\(","\)\)\}&`/);
  });

  test("on every refusal path, not just one", () => {
    /* PM 2027-01-02: refusals now go through areaBack (system-privacy and
       failure paths) or carry area inline (offline-safety and local-vet
       paths) - every refusal preserves the area context. */
    assert.equal((ACTIONS.match(/areaBack\(areaIds, areaId, areaOnly\)/g) ?? []).length, 2,
      "system-privacy and the failure path carry area+picked via areaBack");
    /* area is carried inline in the local-vet `back` and the offline-safety
       redirect, and via areaBack in the other two - all four refusal paths. */
    assert.ok((ACTIONS.match(/&area=\$\{encodeURIComponent\(areaId\)}/g) ?? []).length >= 2,
      "local-vet and offline-safety refusals carry area= inline");
    assert.ok((ACTIONS.match(/area=\$\{encodeURIComponent\(areaId\)\}&/g) ?? []).length >= 1,
      "areaBack emits area=");
  });

  test("PM 2027-01-02: an area-ROW ask (areaOnly) comes back with area but WITHOUT picked, so the fixed-area branch fires and no dropdown shows", () => {
    /* The 2026-12-30 rule stands for the multi-select case: `picked` (not
       `area`) re-selects several areas in the dropdown. But an ask from an
       area row (Lohar Chaul -> Locals -> Ask Locals) has NO dropdown to
       restore - sending only `picked` made the re-rendered page fall into
       the free-ask branch and show the multi-select anyway. areaBack
       sends `area` and skips `picked` when areaOnly. */
    assert.match(ACTIONS, /function areaBack\(areaIds: string\[\], areaId: string \| undefined, areaOnly: boolean\): string \{/);
    assert.match(ACTIONS, /if \(!areaOnly\) out \+= pickedBack\(areaIds, areaId\);/);
    assert.match(ACTIONS, /let out = areaId \? `area=\$\{encodeURIComponent\(areaId\)\}&` : "";/);
  });
});

describe("the dropdown stays on the screen", () => {
  test("the fixed-area branch fires only when no multi-picks came back (area-row ask), and the dropdown stays when picked is present", () => {
    assert.match(PAGE, /\) : area && pickedIds\.length === 0 \? \(/,
      "area without picked = area-row ask = no dropdown (PM 2027-01-02); picked present = dropdown re-selected (PM 2026-12-30)");
  });

  test("and what was picked is picked again", () => {
    assert.match(PAGE, /defaultSelected=\{pickedIds\.length > 0 \? pickedIds : \(area \?\? searchAreaId\(\) \?\? undefined\)\}/);
  });

  test("the selector takes several defaults, not one", () => {
    assert.match(SELECT, /defaultSelected\?: string \| string\[\];/);
    assert.match(SELECT, /Array\.isArray\(defaultSelected\) \? defaultSelected : defaultSelected \? \[defaultSelected\] : \[\]/);
  });

  test("a stale or unknown id cannot come back selected", () => {
    assert.match(SELECT, /\.filter\(\(id\) => options\.some\(\(o\) => o\.id === id\)\)/);
    assert.match(PAGE, /\.filter\(\(id\) => areas\.areaById\(id\)\)/);
  });

  test("and the cap still holds on the way back in", () => {
    assert.match(SELECT, /\.slice\(0, MAX_AREAS\)/);
  });
});

describe("the copy names everyone who is actually asked", () => {
  test("the fixed-area line names that one area, as it always did", () => {
    assert.match(PAGE, /const localsOf = `locals of \$\{askedNames\}`;/);
    assert.match(PAGE, /For \{askedNames\} - only \{localsOf\} are asked\./);
  });

  test("the two lines that depend on the LIVE selection read it, not the URL", () => {
    /* PM 2026-12-30: these cannot be written on the server. The selection
       is a <select multiple> the person is still editing, and the server
       fell back to areasSnapshot()[0] - the city's first area - so the
       loader said "Adarsh Nagar" to someone who had picked five others. */
    assert.match(PAGE, /<AskWaitNote initial=\{askedAreas\} notifiesLocals=\{notifiesLocals\} \/>/);
    assert.match(PAGE, /<AskAudience initial=\{askedAreas\} before="Once you ask, " after=" are notified\." \/>/);
  });

  test("several areas are not read out one by one", () => {
    /* PM 2026-12-30: "it's very difficult to say please wait while we
       notify locals of Ashok Nagar, Eklavya Colony, Ganesh Ghati, blah
       blah blah." One is named; several are "the selected areas". This
       screen only. */
    const aud = read("src/frontend/components/AskAudience.tsx");
    assert.match(aud, /if \(names\.length === 1\) return `locals of \$\{names\[0\]\}`;/);
    assert.match(aud, /if \(names\.length > 1\) return "locals of the selected areas";/);
    assert.match(aud, /return "locals of the area you pick";/, "and none picked names nobody");
  });

  test("the selector announces what is picked, so the copy can follow", () => {
    const sel = read("src/frontend/components/AreaMultiSelect.tsx");
    assert.match(sel, /window\.dispatchEvent\(new CustomEvent\(ASK_AREAS_EVENT, \{ detail: \{ names \} \}\)\)/);
    assert.match(sel, /\}, \[picked, options\]\);/, "on mount and on every change");
  });

  test("several areas are listed, not reduced to the first", () => {
    assert.match(PAGE, /askedAreas\.slice\(0, -1\)\.join\(", "\)\} and \$\{askedAreas\[askedAreas\.length - 1\]\}/);
  });

  test("one area still reads exactly as it did", () => {
    assert.match(PAGE, /askedAreas\.length === 1\s*\n?\s*\? askedAreas\[0\]/);
  });

  test("and with none chosen it falls back rather than naming nobody", () => {
    assert.match(PAGE, /askedAreas\.length === 0\s*\n?\s*\? \(mapArea\?\.name \?\? "this area"\)/);
  });

  test("no line names an area the person did not choose", () => {
    const body = PAGE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
    assert.equal((body.match(/mapArea\?\.name \?\? "this area"/g) ?? []).length, 1,
      "only the fallback inside askedNames may name the map's area");
  });
});
