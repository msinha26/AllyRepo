/* S9 - Pick details (Journeys 2, 5, 8) */

import { requireUser } from "@/lib/session";
import * as areas from "@/lib/areas";
import Link from "next/link";
import { notFound } from "next/navigation";
import {allyQualitiesFor, db, forYou, myRequests, placeDetail, placeFlagTally, profile, weekdayName} from "@/lib/store";
import { safetyFlagFor, withinBudget, BUDGET_TOLERANCE_PCT } from "@/lib/rules";
import * as rules from "@/lib/rules";
import { SafetyFlag, SourceLink } from "@/components/Trust";
import { formatDistance, formatTravel, usefulFor } from "@/lib/format";
import { PickActions } from "./PickActions";

export default async function PickDetailsPage({
  params, searchParams,
}: {
  params: Promise<{ placeId: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  /* Identity is established HERE, not only in the layout: a layout and
     its page render concurrently, so the page must not read the store before
     it has said who it is reading for. */
  await requireUser();
  await areas.getAreas();

  const { placeId } = await params;
  const { from } = await searchParams;

  /* Through the Place Details call (item 44), which is the costlier SKU tier
     and so is used HERE and never for a list. The seed record supplies the
     qualities the API does not carry. */
  const detail = await placeDetail(placeId, from);
  if (!detail) notFound();
  /* Ally's own record of what the place is like, cited as ally_records and
     never attributed to Google (item 46). */
  const qualities = allyQualitiesFor(placeId);

  // Find the pick that produced this view, so feedback attaches to a real
  // impression rather than to a bare place id.
  /* Constitutional 2026-12-16: a curation pipeline failure must not 500
     this page - Home wraps the same call in safeRail; here the detail card
     still renders without the pick context. */
  try {
    await forYou();
  } catch (e) {
    console.warn("pick detail: forYou failed, rendering without pick context -",
      e instanceof Error ? e.message : String(e));
  }
  const pick =
    myRequests().flatMap((r) => r.picks).find((p) => p.placeId === placeId && (!from || p.id.includes(from))) ??
    myRequests().flatMap((r) => r.picks).find((p) => p.placeId === placeId);

  const p = profile();
  const weekday = new Date().getDay();
  const hours = detail.hours[weekday];
  const flags = db().placeFlags.filter((f) => f.googlePlaceId === placeId);
  const flag = safetyFlagFor(flags);
  /* What everyone who went said - read across members, unlike every other
     read on this screen (PM 2026-12-30). It never throws: a tally is an
     extra on the card, never the thing that decides whether it renders. */
  const tally = await placeFlagTally(placeId);
  /* PM rule 2026-12-03 ("no test data"): the seed's place-to-area table
     was demo data. The area is the one the REQUEST that produced this
     pick was asked in - real, and already in the pick's own request. */
  const pickRequest = myRequests().find((r) => r.picks.some((pk) => pk.placeId === placeId));
  const areaName = areas.areaById(pickRequest?.areaId ?? "")?.name ?? "";

  const inBudget = withinBudget(detail.priceMinor, p.budgetDefaultMinor);
  const localSaid = db().messages.find((m) => /quiet|calm|front room|well lit/i.test(m.body));

  return (
    <div className="wrap mid">
      <Link href={from ? `/ask/${from}` : "/home"} className="back">← Back</Link>

      <div className="row" style={{ alignItems: "flex-start", gap: 12 }}>
        <h1 className="h1">{detail.name}</h1>
        {flag && <SafetyFlag flag={flag} />}
      </div>

      {/* PM 2026-12-30: ONE meta line under the name - where it is, how far,
          how long, and what it is actually for. What the place is for comes
          from the API's own categories and review summary; a metro station
          says metro, and the traffic itself is not something the Places API
          carries, so it is never claimed. Joined with the same separator the
          rest of the line uses, and an empty part never leaves a stray dot. */}
      <p className="meta" style={{ margin: 0 }}>
        {[
          areaName,
          pick ? formatDistance(pick.distanceM) : "",
          pick?.travelTimeS ? formatTravel(pick.travelTimeS, pick.travelMode, pick.travelTimeEstimated) : "",
          usefulFor(detail.categories, detail.reviewSummary),
        ].filter(Boolean).join(" · ")}
      </p>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="row">
          <span style={{ fontSize: 14 }}>Hours today, {weekdayName(weekday)}</span>
          <strong style={{ fontSize: 14 }}>
            {hours ? `${hours[0]} to ${hours[1]}` : "Closed today"}
          </strong>
        </div>

        <hr className="divider" />

        <div className="row">
          <span style={{ fontSize: 14 }}>Price against your budget</span>
          <strong style={{ fontSize: 14, color: inBudget ? "var(--safe-ink)" : "var(--warn-ink)" }}>
            {detail.priceMinor === null
              ? "no typical spend"
              : `₹${(detail.priceMinor / 100).toFixed(0)} vs your ₹${((p.budgetDefaultMinor ?? 0) / 100).toFixed(0)}`}
          </strong>
        </div>
        {detail.priceMinor !== null && !inBudget && (
          <span className="muted" style={{ fontSize: 12 }}>
            More than {BUDGET_TOLERANCE_PCT}% over your usual, so Ally would not have suggested this
            without you asking for it.
          </span>
        )}

        <hr className="divider" />

        {/* PM 2026-12-30: the reason sits to the RIGHT of its label, like the
            hours and the price above it - label left, value right, one
            column of values down the card. A reason can run to a sentence,
            so the row tops-align and the text stays right-aligned as it
            wraps. The caption stays on its own full-width line below. */}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <span style={{ fontSize: 14 }}>Why it fits you</span>
            <strong style={{ fontSize: 15, fontFamily: "var(--font-head)", textAlign: "right" }}>
              {pick?.reason ?? qualities.slice(0, 2).join(", ")}
            </strong>
          </div>
          <span className="muted" style={{ fontSize: 12 }}>
            From what Ally has learned about you, and what this place is actually like.
          </span>
        </div>

        {pick && (
          <>
            <hr className="divider" />
            <div className="row">
              <span style={{ fontSize: 14 }}>Where this came from</span>
              <SourceLink source={pick.source} />
            </div>
          </>
        )}
      </div>

      {/* The flag's own source, spelled out. Ally never gives its own safety
          judgement (PRD 8.3).

          PM 2026-12-30: headed "Is it safe?" until now - a question this
          card deliberately refuses to answer, which set up an answer the
          body then declined to give. It holds two things, members' flags
          and Google's reviews, and "What people say" is true of both. */}
      <div className="card flat" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <strong className="h2">What people say</strong>

        {/* WHAT EVERYONE WHO WENT SAID. PM 2026-12-30: shown IN ADDITION to
            the flag (or to the no-flag line below), and counting EVERY
            member, not only verified ones - the verified-only percentage
            above is untouched, and these two are never added together.
            Said in words rather than as a percentage, so there is no
            mistaking a tally for the flag. */}
        {tally.lines.map((l) => (
          <p key={l.said} style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>
            {l.count} {l.count === 1 ? "local" : "locals"} {l.said}.
          </p>
        ))}
        {tally.typed > 0 && (
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>
            {tally.typed} {tally.typed === 1 ? "local" : "locals"} left a note of their own.
          </p>
        )}

        {flag ? (
          <>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }}>
              {flag.kind === "safe"
                ? `${flag.percent}% of the ${flag.count} verified members who went say it's fine.`
                : `${flag.percent}% of the ${flag.count} verified members who went say take care here.`}
            </p>
            <span className="muted" style={{ fontSize: 12 }}>
              This comes only from verified members&apos; own flags. Ally has no opinion of its own on
              safety.
            </span>
          </>
        ) : tally.total > rules.PLACE_FLAGS_NOT_NEW_ANY_MORE ? (
          /* PM 2026-12-30: past this many flags the sentence below is simply
             untrue of the place - plenty of people have been - so it goes,
             and the tally above stands on its own. There is still no flag,
             because the flag counts verified members only. */
          <span className="muted" style={{ fontSize: 12 }}>
            There is no verified-member flag on this place yet. What people said is above.
          </span>
        ) : (
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55 }} className="muted">
            Not enough verified members have flagged this place yet, so there is no flag. That is not a
            bad sign: it may simply be new.
          </p>
        )}

        {detail.rating !== null && (
          <span className="muted" style={{ fontSize: 12 }}>
            Beside that, Google rates it {detail.rating} from{" "}
            {detail.reviewCount?.toLocaleString("en-IN")} reviews: &ldquo;{detail.reviewSummary}&rdquo;{" "}
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(detail.name)}`}
              target="_blank"
              rel="noreferrer"
            >
              Reviews on Google
            </a>
            . Google&apos;s rating is shown beside the flag and never counted into it.
          </span>
        )}
      </div>

      {localSaid && (
        <div className="card flat" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <strong className="h2">What a local said</strong>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55 }}>&ldquo;{localSaid.body}&rdquo;</p>
          <span className="muted" style={{ fontSize: 12 }}>
            In their words, from a verified local. Not restated as Ally&apos;s own fact.
          </span>
        </div>
      )}

      <PickActions
        pickId={pick?.id ?? ""}
        placeName={detail.name}
        mapsUrl={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(detail.name)}`}
        areaId={pickRequest?.areaId ?? ""}
      />
    </div>
  );
}
