"use client";

/* The home-page chatbot, in the rail where the history list used to be.
   Collapsed it is a single chat icon; opened it is a vertical chat. The
   person can cross it out (✕) to end the session - until then it stays.
   Text only: no images or multimedia. Every exchange is also a question in
   the Chats tab. */

import { useEffect, useOptimistic, useRef, useState } from "react";
import { chatbotAskAction, chatbotFeedbackAction, chatbotToggleAction } from "@/lib/actions";
import {
  asksNothing, chatNotice, COULD_NOT_UNDERSTAND, greetingReply, isGreetingOnly,
  isNonQuestion, nonQuestionReply, tidyAnswerText,
} from "@/lib/chatbot";

interface Msg {
  id: string;
  role: "user" | "ally";
  text: string;
  sources?: Array<{ name: string; url: string }>;
  requestId?: string | null;
  vote?: "like" | "dislike" | null;
  /** PM 2026-12-27: why Ally suggested something, when the person asks -
     the personalised reason is always the first line. */
  whySuggested?: string[] | null;
  /** Shown before the server has confirmed it. No thumbs on one of these:
     the vote forms post a messageId, and this message has none yet. */
  optimistic?: boolean;
}

/* Thumbs up/down below ALLY's response, looking exactly like the curation
   thumbs (border-only; the glyph fills when pressed). PM 2026-12-16: they
   appear only on hover over the response; once clicked, only the clicked
   thumb remains and the vote is LOCKED - it can never be changed or undone. */
function ChatbotVote({ messageId, vote }: { messageId: string; vote: "like" | "dislike" | null }) {
  /* PM 2026-12-29: "it should be instant... the user clicks thumbs up and
     the user keeps waiting before the thumbs up becomes colored."

     The vote was read from the server alone, and chatbotFeedbackAction
     awaits mirrorIdle(8_000) and a revalidate before it answers. The write
     is worth waiting for; the colour is not - the person has told us which
     way they voted, and that is the fact being displayed.

     So the thumb fills on the click and the write carries on behind it.
     The server value is still what survives a reload: it is hydrated from
     chatbot_feedback, and `picked` only stands in front of it until the
     round trip lands on the same answer. */
  /* PM 2026-12-29: ON CLICK, NOT IN THE ACTION.
     A setState inside a form `action` is a TRANSITION update, and React
     does not commit one until the transition finishes - which here means
     after chatbotToggleAction has awaited mirrorIdle(8_000) and the page
     has revalidated. Dismiss took about twenty seconds to close for
     exactly that reason, and the thumbs took the same round trip to fill.
     This file already documents the trap, for the textbox: "setQuestion
     was a transition update, and React replays an optimistic render
     against the last COMMITTED state". The same trap, two more times.
     A click handler is a discrete event: it commits at once, and it runs
     before the form submits, so the action still sees what it needs. */
  const [picked, setPicked] = useState<"like" | "dislike" | null>(null);
  const current = picked ?? vote;
  /* PM 2026-12-27: "make the like-dislike easily clickable so the user
     doesn't have to click multiple times". It was 22x26 around a 12px
     glyph - under half the 44px every other control in the app uses, so
     most of what looks like the button was not the button. The TARGET is
     44x44 now; the drawn circle stays small, because the padding does the
     work and the thumbs must not grow into the answer above them. */
  const baseBtn = {
    font: "inherit" as const, minHeight: 44, minWidth: 44, padding: 0,
    display: "inline-flex" as const, alignItems: "center", justifyContent: "center",
    borderRadius: 999, background: "transparent",
  };
  const ThumbIcon = ({ down, filled }: { down?: boolean; filled?: boolean }) => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {down ? (
        <>
          <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3z" />
          <path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3" />
        </>
      ) : (
        <>
          <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3z" />
          <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
        </>
      )}
    </svg>
  );
  /* Voted: only the voted thumb stays, filled, and locked (no form, no toggle). */
  if (current) {
    return (
      <span className="hover-reveal is-answered" style={{ display: "flex", marginTop: 2 }}>
        <span
          aria-label={current === "like" ? "You liked this answer" : "You disliked this answer"}
          title={current === "like" ? "Liked" : "Not helpful"}
          /* PM 2026-12-27: "what is this large circle on the thumb? The
             circle is not supposed to be so large. Remove the circle
             altogether, just keep the thumb."

             The circle was a 1px border on the BUTTON, and the button
             became 44x44 when the tap target was widened - so the ring
             grew with the target and drew a saucer around a 15px glyph.
             The target stays 44x44 (it must); only the ring goes. The
             coloured glyph is what says which way the vote went. */
          style={{
            ...baseBtn,
            border: "none",
            color: current === "like" ? "var(--lantern-ink)" : "var(--danger)",
            cursor: "default",
          }}
        >
          <ThumbIcon down={current === "dislike"} filled />
        </span>
      </span>
    );
  }
  return (
    /* PM 2026-12-29: "the gap between last row and 2nd last row must be
       removed."

       The stored text has no line break in it at all - the database says
       so: the two reported answers carry only U+2014 and U+2019, and the
       third is plain ASCII. So the gap was never in the words, it was the
       thumbs.

       This control hides with opacity (.hover-reveal), never display:none,
       because a control that disappears from the layout makes the answer
       above it jump on hover. Hidden or not, it therefore takes space -
       and as inline-flex it took that space INSIDE the text, where a 44px
       tap target (NFR 9.6, non-negotiable) joins the last line box of a
       pre-wrap paragraph with 1.35 leading and raises it by some 26px.
       That is the gap, and it was there whether or not the thumbs were
       visible.

       display: flex puts the control on its own row, so the 44px belongs
       to the control instead of to a line of the answer. The target keeps
       its size and the hover behaviour is untouched. */
    <span className="hover-reveal" style={{ display: "flex", gap: 2, marginTop: 0 }}>
      <form action={chatbotFeedbackAction} style={{ display: "inline-flex" }}>
        <input type="hidden" name="messageId" value={messageId} />
        <input type="hidden" name="action" value="like" />
        <button
          type="submit"
          className="thumb-btn"
          onClick={() => setPicked("like")}
          aria-label="Like this answer"
          title="Like"
          style={{ ...baseBtn, border: "none", color: "var(--ink-muted)", cursor: "pointer" }}
        >
          <ThumbIcon />
        </button>
      </form>
      <form action={chatbotFeedbackAction} style={{ display: "inline-flex" }}>
        <input type="hidden" name="messageId" value={messageId} />
        <input type="hidden" name="action" value="dislike" />
        <button
          type="submit"
          className="thumb-btn"
          onClick={() => setPicked("dislike")}
          aria-label="Dislike this answer"
          title="Not helpful"
          style={{ ...baseBtn, border: "none", color: "var(--ink-muted)", cursor: "pointer" }}
        >
          <ThumbIcon down />
        </button>
      </form>
    </span>
  );
}

export function HomeChatbot({
  city,
  scope,
  firstName,
  open,
  messages,
}: {
  city: string;
  /** PM 2026-12-29: the first Ally reply of a session greets by first name.
   *  The server does it for every reply it writes; this is here so the
   *  OPTIMISTIC refusal greets identically and the line does not rewrite
   *  itself a moment later. */
  firstName: string;
  /** What the chat says it answers about, named in the notice above it
      (PM 2026-12-28). Home passes the settle-in state. */
  scope: string;
  open: boolean;
  messages: Msg[];
}) {
  /* THE BOX IS UNCONTROLLED, and cleared through the form rather than
     through state (PM 2026-12-21: "When user types question and presses
     enter - question must be cleared from the textbox").

     It WAS controlled, and the action did call setQuestion("") before
     awaiting the server. That is a TRANSITION update, and React replays
     an optimistic render against the last COMMITTED state - so the echo
     bubble and "Ally is finding an answer..." appeared at once while the
     textarea still held every word, until the whole round trip came
     back. That round trip is seconds long now that the city answer runs
     a web search in front of the model, which is exactly the wait this
     screen was changed to make visible.

     form.reset() clears the DOM node itself, in the same tick as the
     echo, with no state to be deferred. */
  const formRef = useRef<HTMLFormElement | null>(null);
  /* THE QUESTION APPEARS THE MOMENT IT IS SENT, and Ally's side shows it is
     working (PM 2026-12-20). The form posts a server action, so until now
     nothing moved until the whole round trip came back: the textbox
     emptied and the screen sat still. That wait got longer when the city
     answer gained a web search in front of the model, which is exactly
     when a person starts wondering whether Enter did anything.

     useOptimistic, not a second piece of state: the echoed question lives
     only until the server's own list arrives, and then it is replaced by
     the real message rather than having to be cleared. A failed action
     unwinds it for the same reason - no orphan bubble for an answer that
     never came. */
  const [shown, echoQuestion] = useOptimistic(
    messages,
    (current: Msg[], text: string): Msg[] => {
      const asked: Msg = { id: `asking-${current.length}`, role: "user", text, optimistic: true };
      /* PM 2026-12-27: "there is no message shown to user saying that AI
         could not understand what the user types. All user saw is 'AI is
         thinking'."

         It WAS shown - eventually. Deciding it costs no network and takes
         about 3ms (vetChatbotQuestion refuses "JGDJDGW" outright), but the
         decision was reached only on the server, so the refusal could not
         reach the screen until the whole round trip had finished: the
         awaited chatbot_messages writes, then /home re-rendering every
         rail. For those seconds the person watched "Ally is finding an
         answer" for a question Ally had already decided it could not read.

         So the answer is echoed with the question. asksNothing() is the
         SAME function the server vets with - imported, not copied, so the
         rule still has one definition - and the server still writes the
         authoritative message, which replaces this one when it lands. */
      /* PM 2026-12-29: a greeting is answered, not refused - and the
         optimistic reply must be the SAME one the server writes, or the
         line rewrites itself a moment later. */
      if (isGreetingOnly(text)) {
        const greet = !current.some((m) => m.role === "ally") && firstName
          ? `Hi ${firstName}. ` : "";
        return [...current, asked, {
          id: `greeting-${current.length}`, role: "ally",
          text: `${greet}${greetingReply(city)}`, optimistic: true,
        }];
      }
      /* PM 2026-12-30: "nothing" is not a question and must not be
         answered as one - same reply as the server writes. */
      if (isNonQuestion(text)) {
        const greet = !current.some((m) => m.role === "ally") && firstName
          ? `Hi ${firstName}. ` : "";
        return [...current, asked, {
          id: `nonq-${current.length}`, role: "ally",
          text: `${greet}${nonQuestionReply(city)}`, optimistic: true,
        }];
      }
      if (asksNothing(text)) {
        /* PM 2026-12-29: greeted exactly as the server greets, or the line
           would visibly rewrite itself when the real one lands - the
           server prefixes "Hi <first name>." to the FIRST Ally reply of a
           session, including the code-written refusals. Same condition:
           no Ally message yet. */
        const greet = !current.some((m) => m.role === "ally") && firstName
          ? `Hi ${firstName}. ` : "";
        return [...current, asked, {
          id: `unreadable-${current.length}`, role: "ally",
          text: `${greet}${COULD_NOT_UNDERSTAND}`, optimistic: true,
        }];
      }
      return [...current, asked];
    },
  );
  /* Ally is thinking exactly while an echoed question has no answer yet -
     so NOT when the refusal above has already answered it. The last shown
     message being the person's own is precisely "no answer yet". */
  /* Anything the person has just done that the server has not answered yet:
     the echoed question, and - when the question answers itself - the
     refusal echoed beside it. */
  const echoing = shown.length > messages.length;
  /* PM 2026-12-29, two reports that turned out to be one thing.
     "After clicking Dismiss the chat window collapses after a few seconds
     AND not immediately", and "when user types and hits enter, the chat
     pane opens for a sec and auto collapses".

     WHETHER THE PANEL IS EXPANDED IS A PROPERTY OF THIS TAB, not of the
     account. It was being read from the server, and the server cannot
     answer it:

       - `open` lives only in process memory. hydrateUserContent rebuilds
         the session with `open: false` hardcoded, so any render served by
         an instance that did not handle the ask collapses the panel -
         chatbotAsk sets open=true on ITS instance, the revalidated render
         lands on another, and the pane shuts a second after it opened.
       - And a shut has to wait for chatbotToggleAction, which awaits
         mirrorIdle(8_000) before answering. The write is worth waiting
         for; the panel is not.

     So the server value seeds this and nothing more. Opening and closing
     are local gestures, immediate, and they are not overruled afterwards
     by whichever lambda happens to render next. Two tabs disagreeing about
     an expanded panel is correct - it is their own view. What the server
     still owns is the SESSION: the dismissal boundary, which messages
     belong to it, and what My Queries shows. */
  const [paneOpen, setPaneOpen] = useState(open);
  /* PM 2026-12-29: "FIX why Ally chatbot is hung at 'Ally is finding an
     answer...'". The server guarantees a reply now (ensureChatbotReply),
     but nothing on this side ever gave up: if the function is killed
     outright, or the response never arrives, these dots blink for as
     long as the tab is open and the person has no idea whether to wait
     or ask again. The wait is bounded, as the curation loader's is.
     30s, the same figure, and for the same reason - a real answer runs a
     web search in front of a model. */
  const [answerSlow, setAnswerSlow] = useState(false);
  const thinking = echoing && shown[shown.length - 1]?.role === "user";
  useEffect(() => {
    if (!thinking) { setAnswerSlow(false); return; }
    const t = setTimeout(() => setAnswerSlow(true), 30_000);
    return () => clearTimeout(t);
  }, [thinking]);
  /* A new question must be in view, not below the fold of a 320px box. */
  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [shown.length, thinking]);

  /* EVERY HOOK ABOVE THIS LINE, and the only conditional return below it.
     PM report 2026-12-21, with the console: "React has detected a change
     in the order of Hooks called by HomeChatbot ... Previous render 2.
     undefined, Next render 2. useOptimistic" - and the screen became
     "Something went wrong" the moment anybody clicked the collapsed bar.

     The collapsed card used to return from here, ABOVE useOptimistic,
     useRef and useEffect, so a shut chatbot ran one hook and an open one
     ran five. The bug arrived with the optimistic echo on 2026-12-20
     (the question showing the instant it is sent): the new hook was
     written beside the code that uses it rather than above the return.
     Hooks are positional - the early return has to come last. */
  /* THE CAPSULE, the bar the PM's screenshot shows docked at the foot of
     Home (2026-12-21): a black disc, the word Assistant, one line to type
     in and a violet send. It is the SAME form as before - it posts
     chatbotAskAction, resets through formRef and echoes the question
     optimistically - so nothing behind it changed. It is shown whether
     the chat is open or shut, which also removes the old two-step of
     tapping to open and then typing. */
  const capsule = (
    <form
      ref={formRef}
      className="hm-cap"
      /* Asking opens the panel, and keeps it open when the answer lands -
         the server's own `open` cannot be relied on to say so. On SUBMIT,
         not in the action: a setState inside an action is a transition
         update and does not commit until the round trip ends. onSubmit
         covers Enter and the send button alike. */
      onSubmit={() => setPaneOpen(true)}
      action={async (formData: FormData) => {
        const asked = String(formData.get("question") ?? "").trim();
        if (!asked) return;
        /* Emptied the moment it is sent - the question is in the chat
           above by now, and retyping over it is nobody's intention. */
        formRef.current?.reset();
        echoQuestion(asked);
        await chatbotAskAction(formData);
      }}
    >
      <span className="hm-cap-badge">
        <span className="hm-cap-disc" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M5 10c4-3 10-3 14 0" />
            <path d="M5 15c4 3 10 3 14 0" />
          </svg>
        </span>
        <span className="hm-cap-name">Assistant</span>
      </span>
      <textarea
        name="question"
        className="hm-cap-input"
        rows={1}
        required
        defaultValue=""
        aria-label={`Ask Ally about ${city}`}
        placeholder={`Ask Ally anything about ${city}...`}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <button type="submit" className="hm-cap-send" aria-label="Ask Ally">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="5" y1="12" x2="19" y2="12" />
          <polyline points="13 6 19 12 13 18" />
        </svg>
      </button>
    </form>
  );

  /* Shut means SHUT. The one exception is a question in flight: sent from
     the collapsed capsule, the panel must open AT ONCE with the echoed
     question and the thinking dots - otherwise the person stares at the
     collapsed bar for the whole 2-3 s round trip and only then sees
     question and answer land together.

     PM 2026-12-27, the second report of this: "when user clicks dismiss
     the chatbot does not collapse, it remains open". The test used to be
     `shown.length === 0`, which is the SERVER'S message list, not the
     echo - so the panel stayed open whenever that list came back
     non-empty, no matter what `open` said. Dismiss sets open=false and
     clears the session, but a render served from a cold lambda rebuilds
     the messages from chatbot_messages (open:false, messages present),
     and the old test reopened the panel on its own.

     `thinking` is the echo and only the echo - an optimistic question the
     server has not answered yet - so it cannot be revived by hydration.
     chatbotAsk() sets open=true on every question, so the panel stays up
     once the real answer lands. */
  /* PM 2026-12-29: "test appeared after enter after 3-4 seconds along with
     Ally response."

     This gate was `!thinking`, and `thinking` means the last echoed message
     is the PERSON'S - an answer is still coming. But a question the refusal
     answers on the spot echoes TWO messages, question and refusal, so the
     last one is Ally's and `thinking` is false. With the pane shut, the
     echo was therefore computed and then not rendered: nothing happened on
     Enter, and both lines appeared together when the server came back and
     opened the pane. The gate is `echoing` now - anything the person has
     just done opens the pane, whether or not an answer is still owed. */
  if (!paneOpen && !echoing) return capsule;

  return (
    <>
    <div className="hm-reply">
      <div className="hm-reply-head">
        <strong style={{ color: "var(--ink)" }}>Ally</strong>
        <form action={chatbotToggleAction}>
          <input type="hidden" name="open" value="0" />
          <button
            type="submit"
            className="hm-reply-dismiss"
            /* Shut now; the boundary write carries on behind it. */
            onClick={() => setPaneOpen(false)}
            aria-label="Dismiss the chat"
            title="Dismiss - this ends the session"
          >
            Dismiss
          </button>
        </form>
      </div>

      {/* PM 2026-12-28: the notice now names what may be asked about, before
          the courtesy and ID wording. `scope` is given by Home. */}
      <span className="muted" style={{ fontSize: 11.5, lineHeight: 1.5 }}>{chatNotice(scope)}</span>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 320, overflowY: "auto" }}>
        {messages.length === 0 && (
          <span className="muted" style={{ fontSize: 13 }}>
            {/* PM 2026-12-20: the "Answers come from today's public data,
                with the source linked" half is removed. */}
            Ask anything about {city} - areas, cafés, errands.
          </span>
        )}
        {shown.map((m) => (
          <div
            key={m.id}
            className={m.role === "ally" ? "hover-host" : undefined}
            style={{
              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "88%",
              background: m.role === "user" ? "var(--accent-soft)" : "var(--bg, #f6f6f7)",
              border: "1px solid var(--border)",
              borderRadius: 10,
              padding: "8px 10px",
              fontSize: 13.5,
              /* 1.5 left a wrapped sentence looking double-spaced - the
                 refusal "I am sorry. I can respond to questions /
                 pertaining to Basar only." read as two paragraphs rather
                 than one sentence that ran on (PM 2026-12-21). 1.35 is
                 the leading the rest of the app's small text uses. */
              lineHeight: 1.35,
              whiteSpace: "pre-wrap",
            }}
          >
            {/* PM 2026-12-27: "the gap between the second last and the last
                line is inconsistent". whiteSpace is pre-wrap, so a BLANK
                LINE in the model's text renders as a real empty line -
                much taller than the 1.35 leading a soft-wrapped line gets.
                Trailing newlines were already stripped; runs INSIDE the
                answer were not, so one paragraph break made one gap look
                wrong while every other line sat tight. Runs collapse to a
                single newline, so every line in a bubble is spaced the
                same. A deliberate single break (a short list) still
                breaks. */}
            {tidyAnswerText(m.text)}
            {/* PM 2026-12-27: "why was this suggested" - the reasoning lines,
                personalised first, right under the answer. */}
            {m.role === "ally" && m.whySuggested && m.whySuggested.length > 0 && (
              <span style={{ display: "block", marginTop: 4, fontSize: 12 }}>
                {m.whySuggested.map((w, i) => (
                  <span key={i} style={{ display: "block", color: "var(--ink-soft)" }}>· {w}</span>
                ))}
              </span>
            )}
            {m.sources && m.sources.length > 0 && (
              <span style={{ display: "block", marginTop: 4, fontSize: 11.5 }}>
                {m.sources.map((s) => (
                  <a key={s.url} href={s.url} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>
                    Source: {s.name}
                  </a>
                ))}
              </span>
            )}
            {/* PM 2026-12-16: thumbs below ALLY's response only, revealed on
                hover; once voted, only the voted thumb remains, locked. */}
            {m.role === "ally" && !m.optimistic && <ChatbotVote messageId={m.id} vote={m.vote ?? null} />}
          </div>
        ))}
        {thinking && (
          <div
            style={{
              alignSelf: "flex-start", maxWidth: "88%",
              background: "var(--bg, #f6f6f7)", border: "1px solid var(--border)",
              borderRadius: 10, padding: "8px 10px", fontSize: 13.5, lineHeight: 1.5,
            }}
            role="status"
            aria-live="polite"
          >
            {/* The same blinking dots the curation fetch uses, so a wait
                looks the same wherever it happens. */}
            <span className="muted">
              {answerSlow
                ? "This is taking longer than it should. Nothing you typed was lost - ask again in a moment."
                : "Ally is finding an answer"}
            </span>
            {!answerSlow
              && <span className="working-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* No Ask button: Enter sends, Shift+Enter makes a new line. The
          typing area is tall enough to read what you wrote. */}
    </div>
    {capsule}
    </>
  );
}
