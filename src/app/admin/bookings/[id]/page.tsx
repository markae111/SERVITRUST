import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/AdminShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { BOOKING_COLS, adminStatus, adminTone, when, type Booking } from "@/lib/bookings";
import { ProofGallery } from "@/app/bookings/ProofGallery";

export const metadata = { title: "Booking · ServiTrust" };

export default async function AdminBooking(props: PageProps<"/admin/bookings/[id]">) {
  const { id: raw } = await props.params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  await requireRole("admin");
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(BOOKING_COLS).eq("id", id).maybeSingle();
  if (!data) notFound();
  const b = data as Booking;
  const [v, c, msgs, pays, disp] = await Promise.all([
    supabase.from("vendors").select("business_name").eq("id", b.vendor_id).maybeSingle(),
    supabase.from("profiles").select("full_name").eq("id", b.customer_id).maybeSingle(),
    supabase.from("messages").select("id, sender_id, kind, body, amount, created_at").eq("booking_id", id).order("created_at"),
    supabase.from("payments").select("id, status, amount, currency, created_at").eq("booking_id", id).order("created_at"),
    supabase.from("disputes").select("id, reason, details, outcome, resolution_note, resolved_at, created_at").eq("booking_id", id).order("created_at"),
  ]);
  const who = (sid: string | null) => (sid === null ? "ServiTrust" : sid === b.customer_id ? "Customer" : sid === b.vendor_id ? "Vendor" : "Other");
  return (
    <AdminShell>
      <p><Link href="/admin/bookings">← All bookings</Link></p>
      <h1 className="st-title">{b.service_name} · #{b.id}</h1>
      <div className="st-card st-stack">
        <span className={`st-tag ${adminTone(b.status)}`}>{adminStatus(b.status)}</span>
        <table className="st-table">
          <tbody>
            <tr><td>Customer</td><td>{c.data?.full_name || "No name"}</td></tr>
            <tr><td>Vendor</td><td>{v.data?.business_name ?? "Unknown"} · <Link href={`/vendors/${b.vendor_id}`}>public profile</Link></td></tr>
            <tr><td>When</td><td>{when(b.scheduled_for)}</td></tr>
            <tr><td>Address</td><td>{b.address}</td></tr>
            <tr><td>Job</td><td>{b.description}</td></tr>
            <tr><td>Offer</td><td>{naira(b.offer)}</td></tr>
            {b.quote ? <tr><td>Counter offer</td><td>{naira(b.quote)}</td></tr> : null}
            {b.agreed_price ? <tr><td>Agreed price</td><td>{naira(b.agreed_price)} + fee {naira(b.fee)}</td></tr> : null}
            {b.arrived_at ? <tr><td>Vendor arrived</td><td>{when(b.arrived_at)}</td></tr> : null}
            {b.completed_at ? <tr><td>Marked complete</td><td>{when(b.completed_at)}</td></tr> : null}
            {b.released_at ? <tr><td>Released</td><td>{when(b.released_at)} · payout: {b.payout_status}</td></tr> : null}
            {b.status === "refunded" ? <tr><td>Refund</td><td>{b.refund_status}</td></tr> : null}
            {b.vendor_cancel_reason ? <tr><td>Vendor cancelled because</td><td>{b.vendor_cancel_reason}</td></tr> : null}
          </tbody>
        </table>
      </div>
      {(disp.data ?? []).map((d) => (
        <div key={d.id} className="st-card st-stack" style={{ gap: 6 }}>
          <h2 className="st-h3">Dispute</h2>
          <p><b>{d.reason}</b>{d.details ? `: ${d.details}` : ""}</p>
          <p className="st-muted">{d.resolved_at ? `Resolved ${when(d.resolved_at)}: ${d.outcome === "refund_customer" ? "customer refunded" : "vendor paid"}. ${d.resolution_note ?? ""}` : "Not resolved yet."} {!d.resolved_at ? <Link href="/admin/disputes">Go to disputes</Link> : null}</p>
        </div>
      ))}
      <ProofGallery bookingId={b.id} />
      {(pays.data ?? []).length ? (
        <div className="st-card st-stack">
          <h2 className="st-h3">Payments</h2>
          {(pays.data ?? []).map((p) => <p key={p.id}>{when(p.created_at)} · {p.currency} {Number(p.amount).toLocaleString("en-NG")} · <b>{p.status === "success" ? "Accepted" : p.status === "needs_review" ? "Needs review" : "Rejected"}</b></p>)}
        </div>
      ) : null}
      <div className="st-card st-stack">
        <h2 className="st-h3">History</h2>
        {(msgs.data ?? []).map((m) => (
          <div key={m.id} className="st-stack" style={{ gap: 2, paddingBottom: 8, borderBottom: "1px solid var(--line)" }}>
            <span className="st-muted"><b>{who(m.sender_id)}</b> · {when(m.created_at)}</span>
            <span>{m.kind === "offer" ? `Offer of ${naira(m.amount)}. ` : m.kind === "counter" ? `Counter offer of ${naira(m.amount)}. ` : ""}{m.body}</span>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
