/* REPLAYING THE LIKE/DISLIKE/BOOKMARK LEDGER.
 *
 * PM 2026-12-27: "ensure that items which are liked, disliked, whatever in
 * a curation page - when the user goes to another page and lands back on
 * the curation page, the likes and dislikes must remain the way they were."
 *
 * pick_feedback is APPEND-ONLY. Taking an answer back is its own row
 * (`unlike`, `undislike`, `unsave`), nothing is ever deleted, and the
 * current answer is therefore the LAST row for that pick or place. A
 * replay that forgets this reports "liked" for something un-liked an hour
 * later, which is worse than showing nothing.
 *
 * This lives outside store.ts because it is the part that can be wrong in
 * a way a person sees, and it should be testable without a database.
 *
 * It never invents: categories are not in the ledger and stay empty, and a
 * row whose pick has gone carries nothing to match a card by. */

export interface LedgerRow {
  pickId: string;
  placeId: string | null;
  name: string;
  action: string;
  reason: string | null;
  at: string;
}

export interface LikedSnapshot {
  pickId: string; placeId: string | null; name: string; categories: string[];
}

export interface FeedbackRow {
  pickId: string; placeId: string | null; action: string; reason: string | null; at: string;
}

export interface LedgerState {
  likedPickIds: string[];
  likedSnapshots: LikedSnapshot[];
  feedback: FeedbackRow[];
}

/** Actions that answer "is this bookmarked / not for me", where the newest
 *  row for a pick or place is the answer. Likes are tracked separately
 *  because the rails read them through likedPickIds/likedSnapshots.
 *
 *  PM 2026-12-30: `went` - the "Been here?" flag - was missing, so those
 *  rows were fetched and then silently dropped here. The flag survived in
 *  the database and on the lambda that took it, and vanished from every
 *  other one. It is written as `went` by the enum mapping and carried in
 *  the ledger under the app's own word for it, `been_there`. */
const LEDGER_ACTIONS = new Set(["not_for_me", "undislike", "save", "unsave", "been_there"]);

/** The schema's word for an action, back in the app's own vocabulary.
 *  Only `went` differs; everything else is spelled the same both ways. */
function appAction(action: string): string {
  return action === "went" ? "been_there" : action;
}

/**
 * Merge persisted ledger rows into the in-process state.
 *
 * `rows` must be OLDEST FIRST - the replay depends on it, so that
 * "like, unlike, like" ends liked.
 *
 * In-process state wins throughout: a warm lambda already holds the truth,
 * and this must never resurrect something the person just un-liked.
 */
export function replayPickFeedback(rows: readonly LedgerRow[], state: LedgerState): LedgerState {
  const likedPickIds = [...state.likedPickIds];
  let likedSnapshots = [...state.likedSnapshots];
  const feedback = [...state.feedback];

  for (const row of rows) {
    const r = { ...row, action: appAction(row.action) };
    if (!r.pickId || !r.action) continue;
    if (r.action === "like") {
      if (!likedPickIds.includes(r.pickId)) likedPickIds.push(r.pickId);
      if (r.placeId && !likedSnapshots.some((s) => s.placeId === r.placeId)) {
        likedSnapshots.push({ pickId: r.pickId, placeId: r.placeId, name: r.name, categories: [] });
      }
    } else if (r.action === "unlike") {
      const i = likedPickIds.indexOf(r.pickId);
      if (i !== -1) likedPickIds.splice(i, 1);
      if (r.placeId) likedSnapshots = likedSnapshots.filter((s) => s.placeId !== r.placeId);
    } else if (r.action === "not_for_me") {
      /* PM 2026-12-31: a dislike switches a like OFF. The in-memory path
         already does this; the replay must too, or hydration resurrects
         the like the person just replaced and the thumb snaps back. */
      const i = likedPickIds.indexOf(r.pickId);
      if (i !== -1) likedPickIds.splice(i, 1);
      if (r.placeId) likedSnapshots = likedSnapshots.filter((s) => s.placeId !== r.placeId);
    }
    if (LEDGER_ACTIONS.has(r.action)) {
      const already = feedback.some((x) =>
        x.pickId === r.pickId && x.action === r.action && x.at === r.at);
      if (!already) {
        feedback.push({
          pickId: r.pickId, placeId: r.placeId, action: r.action, reason: r.reason, at: r.at,
        });
      }
    }
  }

  /* NEWEST FIRST. isSavedPick and isDisliked both take the FIRST matching
     row as the current answer, so the order here is the semantics. */
  feedback.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return { likedPickIds, likedSnapshots, feedback };
}
