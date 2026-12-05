import { redirect } from "next/navigation";

// The sales agent now lives inside each campaign (start, pause and its work in the campaign's tabs).
// Its requests from every campaign are in Approvals. Old links (notifications, bookmarks) land there.
export default function SalesAgentRedirect() {
  redirect("/dashboard/sales/approvals");
}
