/* PM 2026-12-26: the "Give us a moment. Ally is finding picks for you."
   message shows ONLY on the landing that follows onboarding's "Looks right"
   (the complete route sets a short-lived ally-just-onboarded cookie, and the
   home page clears it once landed). Every other visit to Home loads with no
   message at all. */
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export default async function HomeLoading() {
  const jar = await cookies();
  if (jar.get("ally-just-onboarded")?.value !== "1") return null;
  return (
    <div
      className="wrap mid"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "60vh",
        textAlign: "center",
        gap: 8,
        fontFamily: "var(--font-body)",
      }}
      role="status"
      aria-label="Ally is finding picks for you"
    >
      <strong style={{ fontSize: 20, lineHeight: 1.35, fontFamily: "var(--font-body)" }}>
        Give us a moment. Ally is finding picks for you.
      </strong>
      <span className="muted" style={{ fontSize: 14, lineHeight: 1.5, fontFamily: "var(--font-body)" }}>
        We’re putting together your personalised curation from what you told us.
      </span>
    </div>
  );
}
