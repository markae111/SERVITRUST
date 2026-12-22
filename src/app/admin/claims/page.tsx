import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ClaimDecision } from "../AdminForms";

export const metadata = { title: "Warranty claims · ServiTrust" };

type C = { id: string; booking_id: number; reason: string; details: string; vendor_response: string | null };

export default async function AdminClaims() {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_open_claims");
  const rows = (data ?? []) as C[];
  return (
    <AdminShell>
      <h1 className="st-title">Warranty claims</h1>
      <p className="st-muted">Claims the customer says are still not fixed. Backing the customer counts against the vendor&apos;s Trust Score.</p>
      {error ? <div className="st-banner err" role="alert"><b>Could not load claims</b>Check your internet connection and refresh the page.</div> : null}
      {rows.length === 0 && !error ? <div className="st-banner ok" role="status"><b>All clear</b>No claims are waiting.</div> : null}
      {rows.map((c) => (
        <section key={c.id} className="st-card st-stack" aria-label={`Claim on booking ${c.booking_id}`}>
          <h2 className="st-h3">Booking #{c.booking_id}</h2>
          <p><b>Customer:</b> {c.details}</p>
          <p><b>Vendor:</b> {c.vendor_response ?? "No response"}</p>
          <p><Link href={`/admin/bookings/${c.booking_id}`}>Read the full booking and chat</Link></p>
          <ClaimDecision claimId={c.id} />
        </section>
      ))}
    </AdminShell>
  );
}
