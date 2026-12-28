/* S14b - Bookmarks (PM 2026-12-16: split from Rhythm into its own tab).

   Everything bookmarked on the curation cards lands here the moment it is
   bookmarked (the bookmark is place-keyed, so a rebuilt list keeps it).
   Each row shows the bookmarked date and an editable note ("why I saved
   this"). Delete is the bookmark icon again - the same toggle as on the
   curation card, so removing it here resets the icon there too. There is
   NO way to add a bookmark from this screen: bookmarks come from curation
   only. */

import { requireUser } from "@/lib/session";

/* PM 2026-12-27: always rendered fresh - a just-pressed bookmark must show
   on this screen without a refresh, so no caching of the list. */
export const dynamic = "force-dynamic";
import { bookmarkRows, currentUser, myRequests, pickWhyItFits, placeDetail } from "@/lib/store";
import { cityById } from "@/lib/cities";
import { BookmarksList, type BookmarkItem } from "./BookmarksList";

export default async function BookmarksPage() {
  await requireUser();
  /* PM 2026-12-17: bookmarked items are fetched FROM the database
     (saved_picks rows, each with the date-time it was bookmarked),
     merged with the in-memory ledger for rows not mirrored yet. */
  const saved = await bookmarkRows();
  const cityName = cityById(currentUser().cityId ?? "")?.name ?? "";

  return (
    <div className="wrap mid">
      <div className="page-head">
        <div>
          <h1 className="h1">Bookmarks</h1>
          {cityName && <p className="meta" style={{ margin: "2px 0 0" }}><span className="pill pill-neutral">📍 {cityName}</span></p>}
          {/* PM 2026-12-17: the duplicate empty-state line under the city
              name is removed - the "No bookmarks yet" card below says it. */}
          <p className="meta" style={{ margin: 0 }}>
            {saved.length > 0 && `${saved.length} saved ${saved.length === 1 ? "place" : "places"}`}
          </p>
        </div>
      </div>

      {saved.length === 0 ? (
        <div className="card flat" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <strong className="h2">No bookmarks yet</strong>
          <span className="muted" style={{ fontSize: 13, lineHeight: 1.6 }}>
            Tap the bookmark icon on any suggestion in the curation list on the Home page and it will
            appear here - with the date you bookmarked it and a note you can edit.
          </span>
        </div>
      ) : (
        /* Rows arrive newest-bookmark-first (savedPicks sorts by the
           ledger's save timestamp, latest first); the list paginates
           after five. The same information the curation card shows is
           looked up by place, so a rebuilt rail (renumbered pick ids)
           still finds it. */
        <BookmarksList items={await Promise.all(saved.map(async (pk) => {
          const placeId = pk.placeId ?? "";
          /* PM 2026-12-28: by PICK ID as well as by place. An EVENT has no
             Google place id of its own, so a place-only lookup could never
             match one - half of why a bookmarked event came out bare. */
          const pick = myRequests().flatMap((r) => r.picks)
            .find((p) => p.id === pk.pickId || (!!placeId && p.placeId === placeId));
          /* PM 2026-12-23: the display name is the PLACE's own name, the
             way the curation card shows it - never a raw pick id or Google
             place id, which is what reached the screen when the snapshot
             name was missing. Resolved from the place record itself. */
          /* "ev-" too: an event's id is as meaningless on screen as a pick
             id, and one reached it ("ev-8h566"). */
          const looksLikeId = !pk.name || pk.name === pk.pickId || /^(pk-|ev-|ChIJ)/i.test(pk.name);
          const detail = placeId ? await placeDetail(placeId).catch(() => null) : null;
          /* A rail in memory still knows the title when the stored row does not. */
          const name = looksLikeId ? (detail?.name ?? pick?.name ?? pk.name) : pk.name;
          const categories = detail?.categories ?? pick?.categories ?? [];
          const item: BookmarkItem = {
            pickId: pk.pickId,
            name,
            categories,
            placeId: pk.placeId,
            at: pk.at,
            note: pk.note,
            /* The in-memory pick when the rail is loaded; otherwise the
               saved_picks row's OWN reason, distance and travel - which it
               has always carried and this screen always ignored. That is
               what gives a bookmarked event the same structure as every
               other row instead of a name and nothing else. */
            pick: pick ? {
              reason: pick.reason,
              distanceM: pick.distanceM,
              travelTimeS: pick.travelTimeS,
              travelMode: pick.travelMode,
              travelTimeEstimated: pick.travelTimeEstimated,
              source: pick.source,
              whyItFits: pickWhyItFits(pick),
            } : pk.reason ? {
              reason: pk.reason,
              distanceM: pk.distanceM ?? 0,
              travelTimeS: pk.travelTimeS ?? null,
              travelMode: null,
              travelTimeEstimated: false,
              source: null,
              whyItFits: [],
            } : null,
          };
          return item;
        }))} />
      )}
    </div>
  );
}
