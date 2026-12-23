import Link from "next/link";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole } from "@/lib/session";

export const metadata = { title: "Opens after approval · ServiTrust" };
const NAMES: Record<string, string> = { Bookings: "Bookings open", Earnings: "Earnings open", Reviews: "Reviews open", Messages: "Messages open", Notifications: "Notifications open", Overview: "Your dashboard opens" };
const bt = { textDecoration: "none" } as const;

export default async function LockedPage(props: PageProps<"/vendor/locked">) {
  const sp = await props.searchParams;
  await requireRole("vendor");
  const v = await getVendorState();
  const key = String(Array.isArray(sp.p) ? sp.p[0] : sp.p ?? "Bookings");
  const rejected = v.status === "rejected";
  const title = rejected ? "Your application needs changes" : `${NAMES[key] ?? "This page opens"} after approval`;
  const text = !v.exists
    ? "Set up and submit your profile first. Customers cannot book or message you until an admin approves it."
    : v.suspended
      ? `Your vendor business is suspended.${v.suspensionReason ? ` Reason: ${v.suspensionReason}` : ""}`
      : rejected
        ? `${v.rejectionReason || "An admin could not approve one of your documents."} Upload a clear photo or scan to continue. Your profile stays hidden from customers until then.`
        : "Your application is under review, so customers cannot book or message you yet. This usually takes 1 to 2 working days. We will notify you here when you are approved.";
  return (
    <VendorShell>
      <div className="c g" style={{ maxWidth: 560, margin: "40px auto", textAlign: "center", justifyItems: "center", padding: 36 }}>
        <span style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--primary-50)", color: "var(--primary-700)", display: "grid", placeItems: "center" }}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        </span>
        <h1 className="h2" style={{ margin: 0 }}>{title}</h1>
        <p className="m" style={{ margin: 0 }}>{text}</p>
        <div className="r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
          {rejected || !v.exists ? <><Link className="b p" href="/vendor/profile" style={bt}>Fix my documents</Link><Link className="o" href="/vendor/services" style={bt}>Set up my services</Link></> : <><Link className="b p" href="/vendor/services" style={bt}>Set up my services</Link><Link className="o" href="/vendor/profile" style={bt}>Check verification status</Link></>}
        </div>
      </div>
    </VendorShell>
  );
}
