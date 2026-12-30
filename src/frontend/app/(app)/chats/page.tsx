/* S11 - Chats, question by question (Journeys 3, 9, 14, 16)
 *
 * PM 2026-12-07, verbatim: "previous questions posted to all locals in an
 * area or selected locals should be listed in the order of date at which
 * update was obtained for the question. Update date is updated once any
 * local or selected local responds to the question. We should show the
 * question, date posted, date updated, posted to {Locals of {area}} or
 * posted to {name of the local}, Response. when question is posted to all
 * locals in the area, the response can comprise of response from different
 * locals in the area. Different response must be clearly distinguished and
 * made visible."
 *
 * This screen used to be THREAD-centric: one row per conversation. Three
 * locals answering one question produced three unrelated rows and the
 * question itself appeared three times, with nothing tying them together.
 * It is now QUESTION-centric - one card per question, every reply grouped
 * under it by the person who wrote it.
 *
 * The question a conversation came from stays on screen either way, which
 * is the original requirement (PRD 7.2 S12): a conversation with a
 * stranger is only legible with the question that produced it.
 */

import { requireUser } from "@/lib/session";
import * as areas from "@/lib/areas";
import Link from "next/link";
import { myQuestions } from "@/lib/store";
import { Empty } from "@/components/States";
import { QuestionsList } from "./QuestionsList";

export default async function ChatsPage() {
  await requireUser();
  /* THE CITY'S AREAS, BEFORE THE QUESTIONS ARE READ.
 
     PM 2026-12-30: "Area pin for the housing / ask locals questions are
     not visible anymore" - and every card read "Posted to locals in your
     city" instead of "Posted to locals of Bakrol". Both come from the same
     failed lookup: myQuestions() turns a request's stored area_id into a
     name through areas.areaById, which reads areasSnapshot() - a
     per-process cache written ONLY by getAreas().
 
     Eight server pages warm it first (home, ask, picks, chats/new,
     profile/edit, the people map, and two API routes). This one did not,
     so on any lambda that had not already served one of those, the
     snapshot was empty, every id missed, and the pins vanished. It reads
     as intermittent because a warm lambda has them - which is why they
     came back on their own earlier today.
 
     requireUser() sets the active CITY but never fetches its areas, so it
     is not enough on its own. The area NAME is persisted nowhere - only
     area_id - so the catalogue is the only thing that can resolve it.
 
     Costs nothing for the 43 baseline cities: getAreas serves the
     committed OSM baseline instantly and refreshes in the background. */
  await areas.getAreas();
  const questions = myQuestions();

  return (
    <div className="wrap mid">
      {/* No back arrow: Chats is a tab at the same level as Home and the
         other tabs, not a screen pushed on top of one. */}
      <div className="page-head">
        <div>
          <h1 className="h1" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            Queries
            {questions.length > 0 && (
              <span className="pill pill-neutral" aria-label={`${questions.length} queries`}>
                {questions.length}
              </span>
            )}
          </h1>
          {/* The posted/response counts live on the tab row, computed per
              selected tab from the actual responses received - not here. */}
          {questions.length === 0 && (
            <p className="meta" style={{ margin: 0 }}>
              Ask your questions to locals here - their replies appear with them. Your chat
              conversation with Ally is shown here too.
            </p>
          )}
        </div>
        {/* PM 2026-12-17: renamed to "Find Company" - this flow is only for
            finding company for local errands. PM 2026-12-24: the button
            lives in the header only when there are queries; on the empty
            screen it sits BELOW the empty container instead (see below). */}
        {questions.length > 0 && (
          <Link href="/chats/new" className="btn" style={{ minHeight: 42 }}>Find Company</Link>
        )}
      </div>

      {questions.length === 0 ? (
        /* NO SECOND BUTTON FOR THE SAME ACTION (PM 2026-12-21): there is
           exactly one "Find Company" on this screen whether or not the
           list is empty. PM 2026-12-24: when the list IS empty, that one
           button moves BELOW the "You haven't asked anything yet"
           container - not in the header, not duplicated under it. */
        <>
          <Empty
            title="You haven't asked anything yet"
            body="Ask locals a question, or chat with Ally from Home - the question and every reply, from locals or from Ally, live here."
          />
          <Link
            href="/chats/new"
            className="btn"
            style={{ minHeight: 42, alignSelf: "flex-start" }}
          >
            Find Company
          </Link>
        </>
      ) : (
        <QuestionsList questions={questions} />
      )}
    </div>
  );
}
