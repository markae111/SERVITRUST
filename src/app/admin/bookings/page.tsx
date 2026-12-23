import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { DataTable, type Row } from "@/components/admin/DataTable";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { totalUi } from "@/lib/customer";

export const metadata = { title: "Bookings · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const STATUS: Record<string, [string, string]> = {
  requested: ["Negotiating", "t-info"], quoted: ["Negotiating", "t-info"], agreed: ["Price agreed", "t-info"], paid: ["In progress", "t-warn"],
  complete: ["Awaiting confirmation", "t-warn"], released: ["Completed", "t-ok"], disputed: ["Disputed", "t-no"],
  declined: ["Cancelled", "t-no"], withdrawn: ["Cancelled", "t-no"], expired: ["Cancelled", "t-no"], refunded: ["Cancelled", "t-no"],
};
const PAY = (s: string): [string, string] => (["paid", "complete", "disputed"].includes(s) ? ["Held", "t-warn"] : s === "released" ? ["Released", "t-ok"] : s === "refunded" ? ["Refunded", "t-info"] : ["Not paid", "t-info"]);

export default async function AdminBookings(props: PageProps<"/admin/bookings">) {
  const sp = await props.searchParams;
  await requireRole("admin");
  const supabase = await createClient();
  const { data, error } = await supabase.from("bookings").select("id, customer_id, vendor_id, service_name, status, agreed_price, fee, quote, offer").order("id", { ascending: false }).limit(300);
  const bk = data ?? [];
  const cids = [...new Set(bk.map((b) => b.customer_id as string))], vids = [...new Set(bk.map((b) => b.vendor_id as string))];
  const [cn, vn] = await Promise.all([
    cids.length ? supabase.from("profiles").select("id, full_name").in("id", cids) : { data: [] },
    vids.length ? supabase.from("vendors").select("id, business_name").in("id", vids) : { data: [] },
  ]);
  const cmap = new Map((cn.data ?? []).map((c) => [c.id as string, c.full_name as string]));
  const vmap = new Map((vn.data ?? []).map((v) => [v.id as string, v.business_name as string]));
  const short = (n: string) => { const p = (n ?? "").trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[p.length - 1][0]}.` : n; };
  const rows: Row[] = bk.map((b) => {
    const [st, sc] = STATUS[b.status as string] ?? [b.status as string, "t-info"];
    const [py, pc] = PAY(b.status as string);
    const total = totalUi(b as Parameters<typeof totalUi>[0]);
    const ref = `#${b.id}`, cust = short(cmap.get(b.customer_id as string) ?? "Customer"), vend = vmap.get(b.vendor_id as string) ?? "Vendor";
    return {
      id: String(b.id), name: ref, filter: st, search: `${ref} ${b.id} ${cust} ${vend} ${b.service_name}`,
      cells: { id: <Link href={`/admin/bookings/${b.id}`} style={{ textDecoration: "underline", fontWeight: 700 }}>{ref}</Link>, customer: cust, vendor: vend, service: b.service_name as string, total: naira(total), payment: <span className={`t ${pc}`}>{py}</span>, status: <span className={`t ${sc}`}>{st}</span> },
      sort: { id: b.id as number, customer: cust, vendor: vend, service: b.service_name as string, total, payment: py, status: st },
    };
  });
  return (
    <AdminShell active="bookings">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>All bookings</h1>
      <div className="c g">
        {error ? <div className="banner err" role="alert"><div><b>Could not load bookings</b>Check your internet connection and refresh the page.</div></div> : null}
        <DataTable searchLabel="Search bookings" placeholder="Search by reference, customer, vendor or service" noun="bookings" sortKey="id" dir={-1} initialQ={one(sp.q)}
          filter={{ label: "Status", options: ["Awaiting confirmation", "Negotiating", "Price agreed", "In progress", "Completed", "Cancelled", "Disputed"] }}
          cols={[{ key: "id", label: "Ref", sort: true }, { key: "customer", label: "Customer", sort: true }, { key: "vendor", label: "Vendor", sort: true }, { key: "service", label: "Service", sort: true }, { key: "total", label: "Total", sort: true }, { key: "payment", label: "Payment", sort: true }, { key: "status", label: "Status", sort: true }]}
          rows={rows}
          extra={<p className="m">Payments marked Held stay with ServiTrust until the customer confirms the job or a dispute is resolved.</p>} />
      </div>
    </AdminShell>
  );
}
