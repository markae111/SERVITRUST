import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { when } from "@/lib/bookings";
import { ProofGallery } from "@/app/bookings/ProofGallery";
import { ResolveForm } from "../AdminForms";

export const metadata = { title: "Disputes · ServiTrust" };

export default async function AdminDisputes() {
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.from("disputes").select("id, booking_id, opened_by, reason, details, outcome, resolution_note, resolved_at, created_at").order("created_at", { ascending: false }).limit(100);
  const all = data ?? [];
  const ids = [...new Set(all.map((d) => d.booking_id))];
  const { data: bks } = ids.length ? await supabase.from("bookings").select("id, service_name, agreed_price, customer_id, vendor_id").in("id", ids) : { data: [] };
  const bk = new Map((bks ?? []).map((b) => [b.id, b]));
  const open = all.filter((d) => !d.resolved_at);
  const done = all.filter((d) => d.resolved_at);
  return (
    <AdminShell>
      <h1 className="st-title">Disputes</h1>
      {error ? <div className="st-banner err" role="alert"><b>Could not load disputes</b>Check your internet connection and refresh the page.</div> : null}
      {open.length === 0 && !error ? <div className="st-banner ok" role="status"><b>All clear</b>No disputes are waiting.</div> : null}
      {open.map((d) => {
        const b = bk.get(d.booking_id);
        return (
          <section key={d.id} className="st-card st-stack" aria-label={`Dispute for booking ${d.booking_id}`}>
            <div className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <h2 className="st-h3">{b?.service_name ?? "Booking"} · #{d.booking_id}</h2>
              <span className="st-tag warn">Payment on hold</span>
            </div>
            <p>Opened by the <b>{b && d.opened_by === b.vendor_id ? "vendor" : "customer"}</b> on {when(d.created_at)}. Amount held: <b>{naira(b?.agreed_price)}</b></p>
            <p><b>{d.reason}</b>{d.details ? `: ${d.details}` : ""}</p>
            <p><Link href={`/admin/bookings/${d.booking_id}`}>Read the full chat and booking</Link></p>
            <ProofGallery bookingId={d.booking_id} />
            <ResolveForm disputeId={d.id} />
          </section>
        );
      })}
      {done.length ? <h2 className="st-title">Resolved</h2> : null}
      {done.map((d) => (
        <div key={d.id} className="st-card st-stack" style={{ gap: 4 }}>
          <b>#{d.booking_id} · {d.reason}</b>
          <span className="st-muted">{when(d.resolved_at)} · {d.outcome === "refund_customer" ? "Customer refunded" : "Vendor paid"}{d.resolution_note ? ` · ${d.resolution_note}` : ""}</span>
        </div>
      ))}
    </AdminShell>
  );
}
