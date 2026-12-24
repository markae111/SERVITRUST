import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { DataTable, type Row } from "@/components/admin/DataTable";
import { canDo, getAdminRole } from "@/lib/admin";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { ProofGallery } from "@/app/bookings/ProofGallery";
import { resolveCase } from "../ui";
import { FormMemory } from "@/components/FormMemory";

export const metadata = { title: "Reports and disputes · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function AdminDisputes(props: PageProps<"/admin/disputes">) {
  const sp = await props.searchParams;
  await requireRole("admin");
  const can = canDo(await getAdminRole(), "disputes");
  const supabase = await createClient();
  const { data, error } = await supabase.from("disputes").select("id, booking_id, opened_by, reason, details, outcome, resolution_note, resolved_at, created_at").order("created_at", { ascending: true }).limit(200);
  const all = (data ?? []).map((d, i) => ({ ...d, num: i + 1 }));
  const ids = [...new Set(all.map((d) => d.booking_id as number))];
  const { data: bks } = ids.length ? await supabase.from("bookings").select("id, service_name, agreed_price, fee, customer_id, vendor_id, status").in("id", ids) : { data: [] };
  const bk = new Map((bks ?? []).map((b) => [b.id as number, b]));
  const open = all.filter((d) => !d.resolved_at).length;
  const list = [...all].reverse();
  const cur = list.find((d) => d.id === one(sp.case)) ?? list.find((d) => !d.resolved_at) ?? list[0];
  const hold = (d: (typeof all)[number]) => (!d.resolved_at ? ["Held", "t-warn"] : d.outcome === "refund_customer" ? ["Refunded to customer", "t-info"] : ["Released to vendor", "t-ok"]);
  const who = (d: (typeof all)[number]) => { const b = bk.get(d.booking_id as number); return b && d.opened_by === b.vendor_id ? "Vendor" : "Customer"; };
  const rows: Row[] = list.map((d) => {
    const b = bk.get(d.booking_id as number); const [h, hc] = hold(d);
    const amt = b ? (b.agreed_price as number) + ((b.fee as number) ?? 0) : 0;
    const st = d.resolved_at ? "Resolved" : "Open";
    return {
      id: d.id as string, name: `#${d.num}`, filter: st, search: `#${d.num} #${d.booking_id} ${d.reason}`,
      cells: { id: <Link className="o" aria-pressed={cur?.id === d.id} href={`/admin/disputes?case=${d.id}`} style={{ textDecoration: "none", display: "inline-flex" }}>#{d.num}</Link>, booking: `#${d.booking_id}`, by: who(d), issue: d.reason as string, amount: naira(amt), hold: <span className={`t ${hc}`}>{h}</span>, status: <span className={`t ${st === "Open" ? "t-warn" : "t-ok"}`}>{st}</span> },
      sort: { id: d.num, booking: d.booking_id as number, by: who(d), issue: d.reason as string, amount: amt, hold: h, status: st },
    };
  });
  const b = cur ? bk.get(cur.booking_id as number) : undefined;
  const scope = cur ? (await supabase.from("booking_scope_items").select("item").eq("booking_id", cur.booking_id as number).order("created_at")).data ?? [] : [];
  const done = one(sp.done), err = one(sp.err);

  return (
    <AdminShell active="disputes">
      <div className="r" style={{ justifyContent: "space-between" }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Reports and disputes</h1><span className="t t-warn">{open} open</span></div>
      {done ? <div className="banner ok" role="status"><div><b>Resolved</b>{done}</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Not saved</b>{err}</div></div> : null}
      {error ? <div className="banner err" role="alert"><div><b>Could not load cases</b>Check your internet connection and refresh the page.</div></div> : null}
      <div className="c g">
        <DataTable searchLabel="Search cases" placeholder="Search by case, booking or issue" noun="cases" sortKey="id" dir={-1}
          filter={{ label: "Status", options: ["Open", "Resolved"] }}
          cols={[{ key: "id", label: "Case", sort: true }, { key: "booking", label: "Booking", sort: true }, { key: "by", label: "Raised by", sort: true }, { key: "issue", label: "Issue", sort: true }, { key: "amount", label: "Amount", sort: true }, { key: "hold", label: "Payment", sort: true }, { key: "status", label: "Status", sort: true }]}
          rows={rows} />
      </div>
      {cur ? (
        <div className="g">
          <div className="c g"><h2 className="h2">Case #{cur.num}</h2>
            <p className="m">{who(cur)} reports: {cur.reason as string} on booking #{cur.booking_id as number}.</p>
            <div className="c"><div className="r"><span className="m">Payment amount</span><b>{naira(b ? (b.agreed_price as number) + ((b.fee as number) ?? 0) : 0)}</b></div>
              <div className="r"><span className="m">Payment status</span><span className={`t ${hold(cur)[1]}`}>{hold(cur)[0]}</span></div>
              {!cur.resolved_at ? <span className="m">This payment stays held by ServiTrust until you resolve the case.</span> : null}</div>
            {!cur.resolved_at && can ? (
              <form action={resolveCase} className="g" style={{ gap: 12 }}><FormMemory id="resolve" />
                <input type="hidden" name="dispute_id" value={cur.id as string} />
                <label className="m">Resolution<select className="i" name="res" defaultValue="refund"><option value="refund">Refund customer in full</option><option value="pay">Pay vendor in full</option></select></label>
                <label className="m">Message to the customer<textarea className="i" name="cust" rows={3} placeholder="Explain the outcome and any refund" required minLength={5} /></label>
                <label className="m">Message to the vendor<textarea className="i" name="vend" rows={3} placeholder="Explain the outcome and what happens next" required minLength={5} /></label>
                <span className="m">Each person only receives their own message.</span>
                <div><button className="b p" type="submit">Resolve case</button></div>
              </form>
            ) : null}
            {!cur.resolved_at && !can ? <div className="banner info" role="note"><div><b>View only</b>Your role cannot resolve cases.</div></div> : null}
            {cur.resolved_at ? <div className="banner ok"><div><b>Resolved</b>Outcome: {hold(cur)[0]}. Both people were notified.{cur.resolution_note ? ` ${cur.resolution_note}` : ""}</div></div> : null}
          </div>
          <div className="c g"><h2 className="h2">Statements from both sides</h2>
            <div className="g"><div className="c"><b>{who(cur)}’s statement</b><p className="m">{cur.reason as string}{cur.details ? `: ${cur.details}` : ""}</p></div>
              <div className="c"><b>{who(cur) === "Customer" ? "Vendor" : "Customer"}’s statement</b><p className="m">No statement yet. Read the chat for their side.</p></div></div>
            <div className="c g"><div className="r"><b>Agreed scope</b><span className="t t-ok">Locked before payment</span></div>
              {scope.length ? <ul>{scope.map((s, i) => <li key={i}>{s.item as string}</li>)}</ul> : <span className="m">No scope items were recorded.</span>}</div>
            <div className="c g"><b>Proof of work uploaded by the vendor</b><ProofGallery bookingId={cur.booking_id as number} />
              <span className="m">Photos cannot be edited or deleted. Compare them with the agreed scope.</span></div>
            <p className="m"><Link href={`/admin/bookings/${cur.booking_id}`} style={{ textDecoration: "underline" }}>Read the full chat and booking</Link> · <Link href="/admin/claims" style={{ textDecoration: "underline" }}>Warranty claims</Link> · <Link href="/admin/payments" style={{ textDecoration: "underline" }}>Payouts and refunds</Link></p>
          </div>
        </div>
      ) : <div className="c"><div className="state"><span className="ico"></span><h3>No cases yet</h3><p>Reports and disputes will appear here.</p></div></div>}
    </AdminShell>
  );
}
