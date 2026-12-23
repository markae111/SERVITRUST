import { redirect } from "next/navigation";
import { requireRole } from "@/lib/session";

// The payout account now lives on the Earnings page, as in the UI.
export default async function BankPage() {
  await requireRole("vendor");
  redirect("/vendor/earnings?acct=1");
}
