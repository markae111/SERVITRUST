import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { DataTable, type Row } from "@/components/admin/DataTable";
import { WorkHistoryPicker } from "@/components/admin/WorkHistoryPicker";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { AREAS } from "@/lib/areas";
import { naira } from "@/lib/format";
import { dmy, tagFor } from "@/lib/adminFmt";
import { adminAct } from "../ui";

export const metadata = { title: "Vendors · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const AREA = new Map(AREAS.flatMap(([, o]) => o.map(([k, l]) => [k, l] as [string, string])));

type V = { id: string; business_name: string; category_id: number | null; city: string | null; area?: string | null; status: string; suspended: boolean; submitted_at: string | null };

export default async function AdminVendors(props: PageProps<"/admin/vendors">) {
  const sp = await props.searchParams;
  await requireRole("admin");
  const supabase = await createClient();
  const [vr, cats, rat, jobs] = await Promise.all([
    supabase.rpc("admin_list_vendors", { p_status: null }),
    supabase.from("categories").select("id, name"),
    supabase.from("vendor_ratings").select("vendor_id, avg_rating, review_count"),
    supabase.from("bookings").select("vendor_id").eq("status", "released").limit(5000),
  ]);
  const vendors = ((vr.data ?? []) as V[]);
  const { data: ar } = vendors.length ? await supabase.from("vendors").select("id, areas").in("id", vendors.map((v) => v.id)) : { data: [] as { id: string; areas: string[] | null }[] };
  const areasOf = new Map((ar ?? []).map((r) => [r.id as string, ((r.areas as string[] | null) ?? []).join(", ")]));
  const cat = new Map((cats.data ?? []).map((c) => [c.id as number, c.name as string]));
  const rating = new Map((rat.data ?? []).map((r) => [r.vendor_id as string, r]));
  const jobCount = new Map<string, number>();
  for (const j of jobs.data ?? []) jobCount.set(j.vendor_id as string, (jobCount.get(j.vendor_id as string) ?? 0) + 1);

  const statusOf = (v: V) => (v.suspended || v.status === "suspended" ? "Suspended" : v.status === "approved" ? "Verified" : v.status === "rejected" ? "Rejected" : v.submitted_at ? "Pending verification" : "Draft");
  const rows: Row[] = vendors.map((v) => {
    const st = statusOf(v);
    const r = rating.get(v.id);
    const avg = r ? Number(r.avg_rating) : 0;
    const area = areasOf.get(v.id) || (v.area && AREA.get(v.area)) || v.city || "";
    const actions = [
      ...(st === "Pending verification" ? [{ label: "Approve", act: "vendor_approve", primary: true }] : []),
      ...(st === "Verified" ? [{ label: "Suspend", act: "vendor_suspend", reason: true, title: "Suspend {name}?", text: "They are removed from search and cannot take new bookings until reinstated.", cta: "Suspend vendor" }] : []),
      ...(st === "Suspended" ? [{ label: "Reinstate", act: "vendor_reinstate", primary: true, reason: true, title: "Reinstate {name}?", text: "They appear in search again and can take new bookings.", cta: "Reinstate vendor" }] : []),
    ];
    return {
      id: v.id, name: v.business_name, filter: st, search: `${v.business_name} ${cat.get(v.category_id ?? -1) ?? ""} ${area}`,
      cells: { name: <b>{v.business_name}</b>, category: cat.get(v.category_id ?? -1) ?? "Not set", area, rating: avg ? `${avg.toFixed(1)} (${r?.review_count})` : "New", jobs: jobCount.get(v.id) ?? 0, status: <span className={`t ${tagFor(st)}`}>{st}</span> },
      sort: { name: v.business_name, category: cat.get(v.category_id ?? -1) ?? "", area, rating: avg, jobs: jobCount.get(v.id) ?? 0, status: st },
      actions: [{ label: "View", href: `/admin/vendors?wh=${v.id}#history` }, ...actions],
    };
  });

  const whId = one(sp.wh) || vendors.find((v) => v.status === "approved")?.id || vendors[0]?.id || "";
  const wh = whId ? await supabase.rpc("vendor_work_history", { p_vendor: whId, p_limit: 10 }) : { data: null };
  const hist = ((wh.data ?? []) as { service: string; date: string; price: number; photos: number; confirmed_by: string }[]);
  const total = vendors.filter((v) => v.status === "approved" && !v.suspended).length;

  return (
    <AdminShell active="vendors">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Vendors</h1>
      <div className="c g">
        {vr.error ? <div className="banner err" role="alert"><div><b>Could not load vendors</b>Check your internet connection and refresh the page.</div></div> : null}
        <DataTable searchLabel="Search vendors" placeholder="Search by name, category or area" noun={`vendors (${total} active in total)`} sortKey="name" selectable onAct={adminAct}
          filter={{ label: "Status", options: ["Verified", "Pending verification", "Suspended", "Rejected", "Draft"] }}
          bulk={[
            { label: "Approve selected", act: "vendor_approve", primary: true },
            { label: "Suspend selected", act: "vendor_suspend", reason: true, title: "Suspend {n} vendors?", text: "They are removed from search and cannot take new bookings until reinstated.", cta: "Suspend vendors" },
          ]}
          cols={[{ key: "name", label: "Vendor", sort: true }, { key: "category", label: "Category", sort: true }, { key: "area", label: "Area", sort: true }, { key: "rating", label: "Rating", sort: true }, { key: "jobs", label: "Jobs", sort: true }, { key: "status", label: "Status", sort: true }]}
          rows={rows} />
      </div>
      <div className="c g" id="history"><h2 className="h2">Vendor work history</h2>
        <p className="m">Finished jobs recorded on ServiTrust. Visible to admins and to the vendor only, never to customers.</p>
        {vendors.length ? <WorkHistoryPicker value={whId} options={vendors.map((v) => ({ v: v.id, t: `${v.business_name}${cat.get(v.category_id ?? -1) ? ` (${cat.get(v.category_id ?? -1)})` : ""}` }))} /> : null}
        <div><table className="tb"><thead><tr><th scope="col">Work done</th><th scope="col">Date</th><th scope="col">Price</th><th scope="col">Photos</th><th scope="col">Confirmation</th></tr></thead>
          <tbody>{hist.map((h, i) => <tr key={i}><td>{h.service}</td><td>{dmy(h.date)}</td><td><b>{naira(h.price)}</b></td><td>{h.photos ? `${h.photos} photos` : "No photos"}</td><td>{h.confirmed_by === "customer" ? "Confirmed by customer" : "Confirmed automatically after 24 hours"}</td></tr>)}</tbody></table>
          {!hist.length ? <p className="m" style={{ margin: "12px 0 0" }}>No finished jobs for this vendor yet.</p> : null}
        </div>
      </div>
      <p className="m">Vendors waiting for verification are also listed in the <Link href="/admin/verification" style={{ textDecoration: "underline" }}>Verification queue</Link>.</p>
    </AdminShell>
  );
}
