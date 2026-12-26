/* E2E REGRESSION, PM 2026-12-25: the workflows changed this session, driven
   end to end through the real store functions the routes call (only the
   external HTTP clients are stubbed, like e2e-regression-2026-12-24):

     1. onboarding with the PM's MS-style answers -> the profile text is
        grammatically clean (marital "and you were", "looking at ... to
        stay", no "the helper", no "is good" tail, "to do intense workout")
     2. the approved public summary is set on the account (Settings shows
        it prepopulated)
     3. Find Company: stage draft with preferences -> confirm -> the question
        lands in My Queries with area pin + preference pins (gender, #tags)
     4. bookmark a curation pick -> Bookmarks screen lists it -> unsave
        from the Bookmarks screen -> gone from the list and the Home card
        no longer shows it as saved
     5. the housing answers survive for the Home housing card
        (home_area chosen areas, anchor_nearer)

   Run: node --experimental-strip-types --test tests/integration/e2e-regression-2026-12-25.test.ts */

import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";

import * as store from "../../src/frontend/lib/store.ts";
import * as auth from "../../src/frontend/lib/auth.ts";
import * as areas from "../../src/frontend/lib/areas.ts";
import { areas as fixtureAreas } from "../../src/frontend/lib/seed.ts";
import { buildParagraphs, buildPublic } from "../../src/frontend/lib/profileText.ts";
import {
  setPlacesClientForTests, seedBackedPlacesStubForTests,
  setGeocodingClientForTests, seedBackedGeocodingStubForTests,
  setEventsClientForTests, seedBackedEventsStubForTests,
} from "../../src/frontend/lib/integrations/index.ts";

setPlacesClientForTests(seedBackedPlacesStubForTests);
setGeocodingClientForTests(seedBackedGeocodingStubForTests);
setEventsClientForTests(seedBackedEventsStubForTests);
areas.setAreaFetcherForTests(async () => []);
areas.setContinuityForTests(fixtureAreas);

const results: string[] = [];
const step = (name: string, ok: boolean, detail = "") => {
  results.push(`${ok ? "DONE" : "ISSUE"} - ${name}${detail ? ` (${detail})` : ""}`);
};

const MS_ANSWERS = {
  name: "MS",
  city: "Bengaluru",
  is_new: "Yes, I'm new here",
  home_area: "HSR Layout | Indiranagar | Jayanagar",
  anchor_address: "Office in HSR Layout",
  anchor_nearer: "Within 10 km is fine",
  has_place: "No, still looking",
  marital_status: "you are single currently. you was in a relationship earlier.",
  food_veg: "simple and home made food is good",
  food_drink: "ayurvedic drink is the best",
  weekends: "do intense workout",
  meeting_people: "Quiet and reserved - I keep to myself | The helper - I like being useful to others",
  looking_for: "locals who can help | just connect with likeminded spiritual people",
  passion: "trying out new dishes",
} as never;

async function signUpAndOnboard(): Promise<string> {
  const r = auth.createAccount({ email: "e2e25@example.in", password: "ally-demo-password", via: "email" });
  auth.confirmAccount(r.token);
  if (!r.account.confirmedAt) auth.confirmAccountById(r.account.id);
  auth.startSession(r.account.id);
  store.setActingUser(r.account.userId);
  await store.establishCity("Bengaluru");
  await areas.getAreas();
  areas.setActiveCity(store.currentUser().cityId ?? "");
  store.applyOnboardingAnswers(
    MS_ANSWERS,
    "Private summary for MS.",
    "I'm MS, new to Bengaluru, looking at HSR Layout, Indiranagar and Jayanagar.",
  );
  store.markOnboardingCompleted(new Date().toISOString());
  return r.account.userId;
}

beforeEach(async () => {
  store.resetStore();
  await signUpAndOnboard();
});

describe("E2E regression 2026-12-25", () => {
  test("1. onboarding -> profile text is clean on the PM's own example answers", () => {
    const priv = buildParagraphs(MS_ANSWERS as never).flat().join(" ");
    const pub = buildPublic(MS_ANSWERS as never);
    const both = priv + " " + pub;
    assert.match(priv, /You're single currently and you were in a relationship earlier\./);
    assert.match(priv, /You're looking at HSR Layout, Indiranagar and Jayanagar to stay\./);
    assert.ok(!/the helper/i.test(both), "no 'the helper' chip");
    assert.ok(!/you was/i.test(both) && !/you're you are|you are you are/i.test(both));
    assert.ok(!/is good|is the best/i.test(both), "no praise tails");
    assert.match(pub, /I like to do intense workout\./);
    assert.match(pub, /spiritual people/);
    step("profile text clean (marital/areas/helper/food/leisure/spiritual)", true);
  });

  test("2. the approved public summary is on the account (Settings prepopulated)", () => {
    const m = store.meView();
    assert.ok(m.publicSummary.summary.includes("new to Bengaluru"), "public summary set at confirm");
    step("public summary prepopulated for Settings", true, m.publicSummary.summary.slice(0, 40));
  });

  test("3. Find Company with preferences -> confirm -> My Queries shows question + pins", async () => {
    const draft = await store.stageChatDraft("Does anyone know a good interior designer here?", {
      gender: "women", tags: ["tech", "reading"], areaId: store.searchAreaId() || null,
    });
    const request = await store.confirmChatDraft();
    assert.equal(request.questionText, "Does anyone know a good interior designer here?");
    const q = store.myQuestions().find((x) => x.request.id === request.id);
    assert.ok(q && !q.isChatbot, "listed in My Queries as a community question");
    assert.ok(q!.areaNames.length > 0, "area pin present");
    assert.deepEqual(q!.prefLabels, ["Women", "#tech", "#reading"]);
    step("ask lands in My Queries with area pin + Women/#tech/#reading pins", true, q!.prefLabels.join(" "));
  });

  test("4. bookmark -> Bookmarks screen -> unsave from there -> gone + Home unsaved", async () => {
    const picks = await store.essentials();
    assert.ok(picks.length > 0, "curation built");
    const pk = picks[0];
    store.recordFeedback(pk.id, "save", null);
    let rows = await store.bookmarkRows();
    assert.ok(rows.some((r) => r.pickId === pk.id), "on the Bookmarks screen");
    assert.ok(store.isSavedPick(pk.id), "Home card shows saved");
    store.recordFeedback(pk.id, "unsave", null);
    rows = await store.bookmarkRows();
    assert.ok(!rows.some((r) => r.pickId === pk.id), "removed from the Bookmarks screen");
    assert.ok(!store.isSavedPick(pk.id), "Home card no longer shows it saved");
    step("bookmark -> listed -> unsave -> gone everywhere", true, pk.name);
  });

  test("5. housing answers intact for the Home housing card", () => {
    const ans = store.onboardingAnswersOf(store.actingUserId());
    assert.equal(ans.home_area?.value, "HSR Layout | Indiranagar | Jayanagar");
    assert.equal(ans.anchor_nearer?.value, "Within 10 km is fine");
    assert.equal(store.answeredHomeAreaName(store.actingUserId()), "HSR Layout");
    step("housing answers present (chosen areas + 10 km preference)", true);
  });

  test("summary report", () => {
    for (const r of results) console.log(r);
    assert.ok(results.every((r) => r.startsWith("DONE")), "every step DONE");
  });
});
