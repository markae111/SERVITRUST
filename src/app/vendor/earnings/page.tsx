import Link from "next/link";
import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { paymentMode } from "@/lib/payments";
import { BANKS, bankName } from "@/lib/banks";
import { naira } from "@/lib/format";
import { ago, nowMs } from "@/lib/customer";
import { changeAccount, requestPayout } from "./actions";
import { FormMemory } from "@/components/FormMemory";

export const metadata = { title: "Earnings · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;
const k = (n: number) => (n >= 1000 ? `₦${Math.round(n / 1000)}k` : `₦${n}`);

export default async function Earnings(props: PageProps<"/vendor/earnings">) {
  const sp = await props.searchParams;
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked?p=Earnings");
  const supabase = await createClient();
  const [rel, acct, req, st] = await Promise.all([
    supabase.from("bookings").select("id, agreed_price, fee, released_at, payout_status").eq("vendor_id", s.id).eq("status", "released").order("released_at", { ascending: false }).limit(500),
    supabase.from("vendor_bank_accounts").select("bank_code, account_number, account_name").eq("vendor_id", s.id).maybeSingle(),
    supabase.from("payout_requests").select("amount").eq("vendor_id", s.id).eq("status", "requested"),
    supabase.from("settings").select("key, value").eq("key", "min_payout"),
  ]);
  const rows = rel.data ?? [];
  const now = nowMs();
  const minPayout = Number(st.data?.[0]?.value) || 5000;
  const net = (r: { agreed_price: number | null }) => r.agreed_price ?? 0;
  const monthKey = (iso: string) => new Date(new Date(iso).getTime() + 3600000).toISOString().slice(0, 7);
  const thisMonth = new Date(now + 3600000).toISOString().slice(0, 7);
  const owed = rows.filter((r) => r.payout_status === "pending" || r.payout_status === "failed").reduce((a, r) => a + net(r), 0);
  const requested = (req.data ?? []).reduce((a, r) => a + (r.amount as number), 0);
  const available = Math.max(0, owed - requested);
  const total = rows.reduce((a, r) => a + net(r), 0);
  const month = rows.filter((r) => r.released_at && monthKey(r.released_at as string) === thisMonth).reduce((a, r) => a + net(r), 0);
  const failed = rows.some((r) => r.payout_status === "failed");
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(new Date(now + 3600000).getUTCFullYear(), new Date(now + 3600000).getUTCMonth() - (5 - i), 1)); return { key: d.toISOString().slice(0, 7), label: new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(d) }; });
  const vals = months.map((m) => rows.filter((r) => r.released_at && monthKey(r.released_at as string) === m.key).reduce((a, r) => a + net(r), 0));
  const max = Math.max(1, ...vals);
  const done = one(sp.done), err = one(sp.err);
  const last4 = acct.data ? (acct.data.account_number as string).slice(-4) : "";
  const card = (label: string, value: string | number, first?: boolean) => <div className="c" data-sp={first ? "1" : undefined}><div><div className="m">{label}</div><div className="s">{value}</div></div><span></span></div>;
  return (
    <VendorShell active="earnings">
      <div className="r"><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Earnings</h1><Link className="b" href="/vendor/earnings?pay=1" style={bt}>Request payout</Link></div>
      {done ? <div className="banner ok" role="status"><div><b>{done.startsWith("Your payout request") ? "Payout requested" : "Done"}</b>{done.startsWith("Your payout request") ? "It usually reaches your account in 1 to 2 working days." : done}</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Not done</b>{err}</div></div> : null}
      {failed && last4 ? <div className="banner err" role="alert"><div><b>Payout failed</b>Your bank could not verify account ending {last4}. Check the account number and try again. Your money is safe and still available.</div></div> : null}
      <div className="c r"><div><b>Payout account</b>
        {acct.data ? <p className="m" style={{ margin: "4px 0" }}>{bankName(acct.data.bank_code as string)} &middot; account ending {last4} &middot; {acct.data.account_name as string}</p> : <p className="m" style={{ margin: "4px 0" }}>No payout account yet. Add one so you can be paid.</p>}
        <p className="m" style={{ margin: 0 }}>Available to pay out: <b>{naira(available)}</b>. Minimum payout {naira(minPayout)}.</p></div>
        <Link className="o" href="/vendor/earnings?acct=1" style={bt}>{acct.data ? "Change account" : "Add account"}</Link></div>
      <div className="g" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>{card("This month", naira(month), true)}{card("Pending payout", naira(owed))}{card("Total earned", naira(total))}{card("Completed jobs", rows.length)}</div>
      <div className="c"><h2 className="h2">Payment history</h2>
        {rows.length ? (
          <table className="tb"><tbody>
            <tr><th scope="col">Date</th><th scope="col">Booking</th><th scope="col">Amount</th><th scope="col">Platform fee</th><th scope="col">Net</th><th scope="col">Status</th></tr>
            {rows.slice(0, 20).map((r) => (
              <tr key={r.id as number}>
                <td>{r.released_at ? ago(r.released_at as string, now) : "-"}</td>
                <td><Link href={`/vendor/bookings/${r.id}`} style={{ textDecoration: "underline" }}>#{r.id as number}</Link></td>
                <td>{naira(net(r) + ((r.fee as number) ?? 0))}</td><td>{naira((r.fee as number) ?? 0)}</td><td>{naira(net(r))}</td>
                <td><span className={`t ${r.payout_status === "paid" ? "t-ok" : r.payout_status === "failed" ? "t-no" : "t-warn"}`}>{r.payout_status === "paid" ? "Paid" : r.payout_status === "failed" ? "Failed" : "Pending"}</span></td>
              </tr>
            ))}
          </tbody></table>
        ) : <p className="m" style={{ margin: 0 }}>No payments yet. Money appears here after a customer confirms a job.</p>}
      </div>
      <div className="c"><h2 className="h2">Earnings by month</h2>
        <div role="img" aria-label={`Bar chart of monthly earnings, ${months[0].label} to ${months[5].label}`} style={{ display: "flex", alignItems: "flex-end", gap: 16, height: 230 }}>
          {months.map((m, i) => (
            <div key={m.key} style={{ flex: 1, display: "grid", justifyItems: "center", gap: 6, alignContent: "end" }}>
              <span className="m" style={{ fontSize: 13 }}>{k(vals[i])}</span>
              <div style={{ width: "100%", maxWidth: 64, height: Math.max(4, Math.round((vals[i] / max) * 160)), background: "linear-gradient(180deg,#F2B632,var(--primary))", borderRadius: "8px 8px 0 0" }}></div>
              <span className="m">{m.label}</span>
            </div>
          ))}
        </div>
      </div>
      {one(sp.pay) === "1" ? (
        <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label="Request payout">
          <h2>Request payout</h2>
          {acct.data ? <p>Money goes to {bankName(acct.data.bank_code as string)}, account ending {last4}.</p> : <p>Add a payout account first.</p>}
          <form action={requestPayout} className="g"><FormMemory id="payout" />
            <label className="m">Amount (&#8358;)<input className="i" name="amount" inputMode="numeric" defaultValue={available >= minPayout ? String(available) : ""} /></label>
            <div className="r"><Link className="o" href="/vendor/earnings" style={bt}>Cancel</Link><button className="b" type="submit" disabled={!acct.data}>Request payout</button></div>
          </form>
        </div></div>
      ) : null}
      {one(sp.acct) === "1" ? (
        <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label="Payout account">
          <h2>Payout account</h2>
          <form action={changeAccount} className="g"><FormMemory id="account" />
            <label className="m">Bank<select className="i" name="bank_code" defaultValue={(acct.data?.bank_code as string) ?? ""} required><option value="" disabled>Choose your bank</option>{BANKS.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}</select></label>
            <label className="m">Account number<input className="i" name="account_number" inputMode="numeric" maxLength={10} placeholder="10 digits" /></label>
            {paymentMode() === "simulated" ? <label className="m">Name on the account<input className="i" name="account_name" defaultValue={(acct.data?.account_name as string) ?? ""} /></label> : null}
            <p className="m" style={{ margin: 0 }}>After any change, payouts wait 24 hours. If you did not make this change, contact ServiTrust straight away.</p>
            <div className="r"><Link className="o" href="/vendor/earnings" style={bt}>Cancel</Link><button className="b p" type="submit">Save account</button></div>
          </form>
        </div></div>
      ) : null}
    </VendorShell>
  );
}
