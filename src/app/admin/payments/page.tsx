import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { when } from "@/lib/bookings";
import { paymentMode } from "@/lib/payments";
import { MarkSent } from "../AdminForms";

export const metadata = { title: "Payouts and refunds · ServiTrust" };

export default async function AdminPayments() {
  await requireRole("admin");
  const supabase = await createClient();
  const [pay, ref, chk] = await Promise.all([
    supabase.from("bookings").select("id, service_name, agreed_price, payout_status, released_at").eq("status", "released").in("payout_status", ["pending", "failed"]).order("released_at"),
    supabase.from("bookings").select("id, service_name, agreed_price, fee, refund_status").eq("status", "refunded").in("refund_status", ["pending", "failed"]).order("id"),
    supabase.from("payments").select("id, booking_id, status, amount, currency, created_at").in("status", ["needs_review", "rejected"]).order("created_at", { ascending: false }).limit(50),
  ]);
  const practice = paymentMode() === "simulated";
  return (
    <AdminShell>
      <h1 className="st-title">Payouts and refunds</h1>
      {practice ? (
        <div className="st-banner warn" role="note"><b>Practice mode</b>The buttons below only record that money was sent. No real money moves. Real transfers through Flutterwave are set up before going live.</div>
      ) : (
        <div className="st-banner info" role="note"><b>Real payments mode</b>Send each payout or refund from your Flutterwave dashboard. Automatic transfers are added before going live.</div>
      )}
      <div className="st-card st-stack">
        <h2 className="st-h3">Payouts to vendors</h2>
        {(pay.data ?? []).length === 0 ? <p className="st-muted">Nothing waiting.</p> : null}
        {(pay.data ?? []).map((b) => (
          <div key={b.id} className="st-stack" style={{ gap: 6, paddingBottom: 10, borderBottom: "1px solid var(--line)" }}>
            <span><Link href={`/admin/bookings/${b.id}`}>{b.service_name} · #{b.id}</Link> · <b>{naira(b.agreed_price)}</b> · released {when(b.released_at)} · {b.payout_status === "failed" ? "Failed, retry" : "Waiting"}</span>
            {practice ? <MarkSent bookingId={b.id} kind="payout" /> : null}
          </div>
        ))}
      </div>
      <div className="st-card st-stack">
        <h2 className="st-h3">Refunds to customers</h2>
        {(ref.data ?? []).length === 0 ? <p className="st-muted">Nothing waiting.</p> : null}
        {(ref.data ?? []).map((b) => (
          <div key={b.id} className="st-stack" style={{ gap: 6, paddingBottom: 10, borderBottom: "1px solid var(--line)" }}>
            <span><Link href={`/admin/bookings/${b.id}`}>{b.service_name} · #{b.id}</Link> · refund <b>{naira((b.agreed_price ?? 0) + (b.fee ?? 0))}</b> (price plus fee) · {b.refund_status === "failed" ? "Failed, retry" : "Waiting"}</span>
            {practice ? <MarkSent bookingId={b.id} kind="refund" /> : null}
          </div>
        ))}
      </div>
      <div className="st-card st-stack">
        <h2 className="st-h3">Payments that need a look</h2>
        {(chk.data ?? []).length === 0 ? <p className="st-muted">Nothing to check.</p> : null}
        {(chk.data ?? []).map((p) => (
          <p key={p.id}><Link href={`/admin/bookings/${p.booking_id}`}>Booking #{p.booking_id}</Link> · {p.currency} {Number(p.amount).toLocaleString("en-NG")} · <b>{p.status === "needs_review" ? "Money arrived that the booking could not accept" : "Wrong amount, not accepted"}</b> · {when(p.created_at)}</p>
        ))}
      </div>
    </AdminShell>
  );
}
