/* S4 - Onboarding. The server half: establish WHO is answering, and hand
   that identity to the client flow so the tab's draft can be checked
   against it (PM 2026-12-24: a draft from another account must never
   boot - signing up as a new email in a tab that had another account's
   draft showed that account's onboarding). */

import { requireUser } from "@/lib/session";
import { currentUser } from "@/lib/store";
import OnboardingFlow from "./OnboardingFlow";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const { account } = await requireUser();
  /* PM 2026-12-26: a Google sign-up's name claim rides on the account - hand
     it to the flow so the name question's box starts pre-filled. Email
     sign-ups get nothing: their display name is an email-handle placeholder
     that must NOT be shown as if it were their name. */
  const googleName = account.via === "google" ? currentUser().displayName : "";
  return <OnboardingFlow userId={account.userId} googleName={googleName} />;
}
