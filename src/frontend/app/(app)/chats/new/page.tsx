/* The Create flow on the chat list: a mic-first question screen for finding
   company, with preferences (gender / interest hashtags / optional
   location). After Ask, the question is LOCKED - this same URL with ?req=
   shows it read-only, and the map of notified locals is one tap away. */

import { requireUser } from "@/lib/session";
import { inappropriateMessage } from "@/lib/chatbot";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { chatDraft, chatDraftFor, currentUser, requestById, searchAreaId } from "@/lib/store";
import { confirmChatAction } from "@/lib/actions";
import * as areas from "@/lib/areas";
import { CreateChatForm } from "./CreateChatForm";
import { ClearOnInput } from "@/components/ClearOnInput";

export const dynamic = "force-dynamic";

export default async function NewChatPage({
  searchParams,
}: {
  searchParams: Promise<{ req?: string; draft?: string; error?: string; q?: string; why?: string }>;
}) {
  await requireUser();
  await areas.getAreas();
  const { req: reqId, draft: draftId, error, q, why } = await searchParams;

  /* The agree step: Ally's AI summary of what the person is looking for
     (read with their location and personality). The map of notified locals
     is shown ONLY after "Yes, I agree". */
  if (draftId) {
    /* PM 2026-12-25: a missing draft must NEVER 404 - the agree GET can
       hit a cold lambda where the in-memory draft is gone. Recover from
       the persisted chat_drafts row; if even that is gone, send the person
       back to the form with their question intact. */
    const draft = await chatDraftFor(currentUser().id, draftId);
    if (!draft || draft.id !== draftId) redirect(`/chats/new?q=${encodeURIComponent(chatDraft()?.question ?? "")}`);
    const area = areas.areaById(draft.prefs.areaId ?? searchAreaId());
    return (
      <div className="wrap mid">
        <Link href="/chats" className="back">← Queries</Link>
        <div className="page-head">
          <div>
            <h1 className="h1">Is this what you&apos;re looking for?</h1>
            <p className="meta" style={{ margin: 0 }}>Ally read your question with your city and personality</p>
          </div>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span className="label" style={{ margin: 0 }}>Your question</span>
          <strong style={{ fontSize: 15, lineHeight: 1.5 }}>{draft.question}</strong>
          <span className="label" style={{ margin: 0 }}>Ally&apos;s summary</span>
          <span style={{ fontSize: 14, lineHeight: 1.55, color: "var(--accent-deep)" }}>“{draft.summary}”</span>
          <span className="muted" style={{ fontSize: 12 }}>
            Asked of {area ? `locals of ${area.name}` : "locals in your area"}
            {draft.prefs.gender ? ` · ${draft.prefs.gender}` : ""}
            {draft.prefs.tags.length > 0 ? ` · ${draft.prefs.tags.map((t) => `#${t}`).join(" ")}` : ""}
          </span>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <form action={confirmChatAction} style={{ flex: 1, minWidth: 160 }}>
            <input type="hidden" name="agree" value="1" />
            <button type="submit" className="btn" style={{ width: "100%", minHeight: 46 }}>Yes, Agree</button>
          </form>
          <form action={confirmChatAction} style={{ flex: 1, minWidth: 160 }}>
            <input type="hidden" name="agree" value="0" />
            <button type="submit" className="btn2" style={{ width: "100%", minHeight: 46 }}>No - let me rephrase</button>
          </form>
        </div>
      </div>
    );
  }

  /* Locked view: the question was asked already, so it shows read-only. */
  if (reqId) {
    const req = requestById(reqId);
    if (!req) notFound();
    const area = areas.areaById(req.areaId ?? "");
    const prefs = req.prefs;
    return (
      <div className="wrap mid">
        <Link href="/chats" className="back">← Queries</Link>
        <div className="page-head">
          <div>
            <h1 className="h1">Your question</h1>
            <p className="meta" style={{ margin: 0 }}>Locked once asked</p>
          </div>
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <strong className="h2" style={{ fontSize: 15 }}>{req.questionText}</strong>
          {req.summary && (
            <span className="muted" style={{ fontSize: 13, lineHeight: 1.55 }}>
              Ally summarized it for the locals as: “{req.summary}”
            </span>
          )}
          <span className="muted" style={{ fontSize: 12 }}>
            Asked of {area ? `locals of ${area.name}` : "locals in your city"}
            {prefs?.gender && prefs.gender !== "any" ? ` · ${prefs.gender}` : ""}
            {prefs && prefs.tags.length > 0 ? ` · ${prefs.tags.map((t) => `#${t}`).join(" ")}` : ""}
          </span>
          <span className="muted" style={{ fontSize: 12 }}>
            You can&apos;t change it here - changing it would mean asking everyone again.
          </span>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href={`/requests/${req.id}/people?from=chats`} className="btn" style={{ minHeight: 44 }}>
            See who was asked (map)
          </Link>
          <Link href="/chats" className="btn2" style={{ minHeight: 44 }}>Queries</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap mid fc">
      {/* The PM's reference, 2026-12-21: a quiet back link, a large light
          title, the lead under it, and the whole form on one white card.
          Nothing it posts changed. */}
      <Link href="/chats" className="fc-back">← Queries</Link>
      {/* PM 2026-12-29: a refusal is about the text that WAS sent. The
          moment the person types or speaks a new one it is answering a
          question that no longer exists, so it takes itself off the
          screen. The notices stay server-rendered from ?error= - only
          their lifetime becomes a client concern. */}
      {/* PM 2026-12-29: the SAME colours /ask uses. These were white cards
          with only a coloured border, so "Sorry, I could not understand"
          looked like an ordinary panel here and like a warning two
          screens away - the person could not learn what a refusal looks
          like. .notice-danger for what Ally will not carry, .notice-warn
          for what it could not read, which is /ask's own rule. */}
      <ClearOnInput>
        {error === "dating" && (
          <div className="notice notice-danger">
            Ally is <strong>not a dating platform</strong> - for finding a dating partner, please use a
            dating app. Find Company here is only for occasional company: errands, a gym partner, a
            foodie, someone to talk a topic through with. Repeated dating requests will get you
            barred from the platform.
          </div>
        )}
        {/* PM 2026-12-20: an inappropriate question is told it is
            inappropriate. Its own banner, deliberately NOT the not-company
            one: that says "Ally can answer it in the Home chat", which for a
            violent, criminal or abusive ask is an invitation to ask it again
            somewhere else. The wording is the shared guardrails' refusal
            shape, passed through from whichever layer refused - the fixed
            rules offline, or the AI gate. Nothing is explained, nothing is
            lectured, and the question is not repeated back. */}
        {/* PM 2026-12-26: gibberish gets the re-type message, not the
            "doesn't require company" one - same card style as the others. */}
        {/* PM 2027-01-02: the system-privacy refusal ("how does Ally work")
            redirected here with error=system&why=... but no banner branch
            existed for it, so the page just re-rendered with no message.
            Same warn card as garbage; the why= carries the fixed refusal. */}
        {error === "system" && (
          <div role="alert" className="notice notice-warn">
            {why && why.trim()
              ? why.slice(0, 300)
              : "I can't answer questions about how Ally works behind the scenes."}
          </div>
        )}
        {error === "garbage" && (
          <div role="alert" className="notice notice-warn">
            {why && why.trim()
              ? why.slice(0, 200)
              : "Sorry, I could not understand what you typed. Please re-type your question again."}
          </div>
        )}
        {error === "inappropriate" && (
          <div className="notice notice-danger">
            {why && why.trim()
              ? why.slice(0, 200)
              /* PM 2026-12-29: one definition of the sentence, in
                 lib/chatbot.ts - this copy had drifted and was not a
                 sentence at all. */
              : inappropriateMessage("this")}
          </div>
        )}
        {error === "notcompany" && (
          <div className="notice notice-warn">
            {/* PM 2026-12-30: it used to say "Ally can answer it in the
                Home chat". For "the difference between distance and
                displacement" that is a dead end - the Home chat is
                city-only and would refuse it. Promising an answer that
                will not come is worse than saying plainly that this is
                not what Ally is for. */}
            This question doesn&apos;t require company - Ally may not be able to help you.
            Please revise your question to something you need company for - an errand, a gym
            partner, someone to talk a topic through with.
          </div>
        )}
        {error === "barred" && (
          <div className="notice notice-danger">
            <strong>You are barred from posting.</strong> Repeated dating-related requests are not
            allowed on Ally - use a dating platform for that.
          </div>
        )}
      </ClearOnInput>
      <header style={{ marginBottom: 24 }}>
        <h1 className="fc-title">Find company</h1>
        <p className="fc-lead">
          Speak or type what you&apos;re looking for - a grocery-shopping companion, a UPSC
          study buddy, advice on anything.
        </p>
      </header>

      <CreateChatForm
        initialQuestion={(q ?? "").slice(0, 400)}
        areas={areas.areasSnapshot().map((a) => ({ id: a.id, name: a.name }))}
        defaultAreaId={searchAreaId()}
        ownInterests={currentUser().interests}
      />
    </div>
  );
}
