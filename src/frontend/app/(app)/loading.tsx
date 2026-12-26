/* PM 2026-12-26: the tab shell shows the branded loader instantly while the
   tapped screen's payload loads - the attached UI exactly: animated "ally"
   wordmark, "Just a moment", "Ally is getting things ready for you.". The nav
   itself is part of the layout and stays rendered throughout. */
import { AllyLoader } from "@/components/AllyLoader";

export default function Loading() {
  return <AllyLoader minHeight="70vh" />;
}
