/* GET /api/cron/mail - scheduled trigger for all transactional email.
 *
 * PM 2027-01-01: the ensure* functions in lib/mail.ts used to run only when
 * the Rhythm or Reports tab rendered, so a reminder window that nobody
 * opened meant no email. This route runs them for EVERY user on a schedule
 * (netlify.toml [functions."api/cron/mail"] schedule, every 10 minutes) so the
 * 30-minutes-before rhythm reminder, the "did you make it?" follow-up, the
 * daily check-in and the day-30/60/90 satisfaction emails all fire on time.
 * Guarded by CRON_SECRET when set. Idempotency stays in mail.ts (outbox). */

import { NextResponse } from "next/server";
import { db, setActingUser } from "@/lib/store";
import {
  ensureCheckinEmails,
  ensureRhythmFollowupEmails,
  ensureRhythmReminderEmails,
  ensureSatisfactionEmails,
} from "@/lib/mail";

export async function GET(req: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("unauthorized", { status: 401 });
  }
  let users = 0;
  for (const u of db().users) {
    setActingUser(u.id);
    try {
      ensureRhythmReminderEmails();
      ensureRhythmFollowupEmails();
      ensureCheckinEmails();
      ensureSatisfactionEmails();
      users += 1;
    } catch {
      /* one user's failure must not stop the rest (PRD 10.6) */
    }
  }
  return NextResponse.json({ ok: true, users });
}
