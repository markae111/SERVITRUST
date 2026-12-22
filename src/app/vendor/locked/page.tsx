import Link from "next/link";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole } from "@/lib/session";

export const metadata = { title: "Opens after approval · ServiTrust" };

export default async function LockedPage() {
  await requireRole("vendor");
  const v = await getVendorState();
  const msg = !v.exists
    ? "Set up and submit your profile first."
    : v.suspended
      ? "Your vendor business is suspended."
      : v.status === "rejected"
        ? "Your application needs changes. Update it and resubmit."
        : "An admin is still checking your application.";
  return (
    <VendorShell>
      <div className="st-card st-narrow">
        <span className="st-tag warn">Locked</span>
        <h1 className="st-title">This opens after approval</h1>
        <p className="st-muted">{msg}</p>
        <div className="st-row">
          <Link href="/vendor" className="st-btn st-primary">See my status</Link>
          <Link href="/vendor/profile" className="st-btn st-outline">Profile and verification</Link>
        </div>
      </div>
    </VendorShell>
  );
}
