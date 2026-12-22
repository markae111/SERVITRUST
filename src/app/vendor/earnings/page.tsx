import Link from "next/link";
import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { when } from "@/lib/bookings";

export const metadata = { title: "Earnings · ServiTrust" };

const PAYOUT: Record<string, string> = { none: "Not started", pending: "Waiting to be sent", paid: "Paid to your bank", failed: "Failed, will be retried" };

export default async function Earnings() {
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  const supabase = await createClient();
  const [rel, held] = await Promise.all([
    supabase.from("bookings").select("id, service_name, agreed_price, released_at, payout_status").eq("vendor_id", s.id).eq("status", "released").order("released_at", { ascending: false }).limit(100),
    supabase.from("bookings").select("id, agreed_price").eq("vendor_id", s.id).in("status", ["paid", "complete", "disputed"]),
  ]);
  const released = rel.data ?? [];
  const sum = (rows: { agreed_price: number | null }[]) => rows.reduce((t, r) => t + (r.agreed_price ?? 0), 0);
  const paid = released.filter((r) => r.payout_status === "paid");
  return (
    <VendorShell>
      <h1 className="st-title">Earnings</h1>
      {rel.error ? <div className="st-banner err" role="alert"><b>Could not load your earnings</b>Check your internet connection and refresh the page.</div> : null}
      <div className="st-grid2">
        <div className="st-card st-stack" style={{ gap: 4 }}><span className="st-muted">Held by ServiTrust (jobs in progress)</span><b className="st-h3">{naira(sum(held.data ?? []))}</b></div>
        <div className="st-card st-stack" style={{ gap: 4 }}><span className="st-muted">Released to you</span><b className="st-h3">{naira(sum(released))}</b></div>
        <div className="st-card st-stack" style={{ gap: 4 }}><span className="st-muted">Already paid to your bank</span><b className="st-h3">{naira(sum(paid))}</b></div>
      </div>
      <div className="st-banner info" role="note"><b>Payouts</b>You earn the agreed price in full. The ServiTrust fee is paid by the customer on top. Add your bank account under Bank account in the menu so you can be paid.</div>
      <div className="st-card st-stack">
        <h2 className="st-h3">Released jobs</h2>
        {released.length === 0 ? <p className="st-muted">No released payments yet.</p> : null}
        {released.map((r) => (
          <div key={r.id} className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap", paddingBottom: 10, borderBottom: "1px solid var(--line)" }}>
            <span><Link href={`/vendor/bookings/${r.id}`}>{r.service_name} · #{r.id}</Link><br /><span className="st-muted">{when(r.released_at)} · {PAYOUT[r.payout_status] ?? r.payout_status}</span></span>
            <b>{naira(r.agreed_price)}</b>
          </div>
        ))}
      </div>
    </VendorShell>
  );
}
