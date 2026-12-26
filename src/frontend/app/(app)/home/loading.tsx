/* PM 2026-12-26: the "Give us a moment. Ally is finding picks for you."
   message shows ONLY on the landing that follows onboarding's "Looks right"
   (the complete route sets a short-lived ally-just-onboarded cookie, and the
   home page clears it once landed). Every other visit to Home loads with no
   message at all. */
import { cookies } from "next/headers";
import { AllyLoader } from "@/components/AllyLoader";

export const dynamic = "force-dynamic";

export default async function HomeLoading() {
  const jar = await cookies();
  if (jar.get("ally-just-onboarded")?.value !== "1") return null;
  return (
    <AllyLoader
      minHeight="60vh"
      heading="Give us a moment. Ally is finding picks for you."
      sub="We’re putting together your personalised curation from what you told us."
    />
  );
}
