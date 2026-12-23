import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { DataTable, type Row } from "@/components/admin/DataTable";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { canDo, getAdminRole } from "@/lib/admin";
import { nowMs } from "@/lib/customer";
import { rel, tagFor } from "@/lib/adminFmt";
import { adminAct } from "./ui";

export const metadata = { title: "Admin · ServiTrust" };

const ST = [
  { bg: "linear-gradient(135deg,#F2ECFD,#DCCFF7)", bd: "#C4B1EE", sh: "rgba(122,79,214,.2)", fg: "#6A3FC4", ic: "linear-gradient(135deg,#8B63E0,#6A3FC4)" },
  { bg: "linear-gradient(135deg,#E9F6EE,#CBEBD8)", bd: "#A9D9BE", sh: "rgba(31,107,69,.2)", fg: "#1F6B45", ic: "linear-gradient(135deg,var(--success-500),var(--success))" },
  { bg: "linear-gradient(135deg,var(--warning-50),var(--warning-100))", bd: "var(--warning-200)", sh: "rgba(138,91,0,.2)", fg: "var(--warning-700)", ic: "linear-gradient(135deg,#C07F0A,var(--warning-700))" },
  { bg: "linear-gradient(135deg,#EAF0FF,#CFDCFB)", bd: "#B3C6F2", sh: "rgba(47,79,163,.2)", fg: "var(--info)", ic: "linear-gradient(135deg,#4C6FD6,var(--info))" },
];
const ICONS = [
  <path key="a" d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />,
  <path key="b" d="M3 9l2-5h14l2 5M3 9v11h18V9M3 9h18M9 20v-6h6v6" />,
  <path key="c" d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4" />,
  <path key="d" d="M12 3l10 18H2zM12 10v5M12 18h.01" />,
];

export default async function AdminHome() {
  await requireRole("admin");
  const role = await getAdminRole();
  const supabase = await createClient();
  const head = { count: "exact" as const, head: true };
  const [users, active, pend, dsp, queue, ppl, cases, cats] = await Promise.all([
    supabase.from("profiles").select("id", head).in("role", ["customer", "vendor"]),
    supabase.from("vendors").select("id", head).eq("status", "approved").eq("suspended", false),
    supabase.from("vendors").select("id", head).eq("status", "pending").not("submitted_at", "is", null),
    supabase.from("disputes").select("id", head).is("resolved_at", null),
    supabase.rpc("admin_list_vendors", { p_status: "pending" }),
    supabase.from("profiles").select("id, full_name, role, suspended").in("role", ["customer", "vendor"]).order("created_at", { ascending: false }).limit(5),
    supabase.from("disputes").select("id, booking_id, reason, opened_by").is("resolved_at", null).order("created_at", { ascending: false }).limit(5),
    supabase.from("categories").select("id, name"),
  ]);
  const nums = [users.count ?? 0, active.count ?? 0, pend.count ?? 0, dsp.count ?? 0];
  const labels = ["Registered users", "Active vendors", "Pending verifications", "Open reports"];
  const cat = new Map((cats.data ?? []).map((c) => [c.id as number, c.name as string]));
  const now = nowMs();
  const q = ((queue.data ?? []) as { id: string; business_name: string; category_id: number | null; submitted_at: string | null }[]).filter((v) => v.submitted_at).slice(0, 5);
  const qrows: Row[] = q.map((v) => ({
    id: v.id, name: v.business_name, search: "", sort: {},
    cells: { name: v.business_name, cat: cat.get(v.category_id ?? -1) ?? "Not set", sub: rel(v.submitted_at, now) },
    actions: canDo(role, "verify") ? [{ label: "Review", href: `/admin/verification?v=${v.id}`, primary: true }, { label: "Reject", act: "vendor_reject", reason: true, title: "Reject {name}?", text: "The vendor is told the reason and can apply again with corrected documents.", cta: "Reject application" }] : [],
  }));
  const people = (ppl.data ?? []).map((p) => ({ ...p, status: p.suspended ? "Suspended" : "Active" }));
  const prows: Row[] = people.map((p) => ({
    id: p.id as string, name: p.full_name as string, search: "", sort: {},
    cells: { name: p.full_name as string, role: p.role === "vendor" ? "Vendor" : "Customer", status: <span className={`t ${tagFor(p.status)}`}>{p.status}</span> },
    actions: [
      { label: "View", href: p.role === "vendor" ? "/admin/vendors" : `/admin/users` },
      ...(canDo(role, "suspend") ? [p.suspended
        ? { label: "Reinstate", act: p.role === "vendor" ? "vendor_reinstate" : "user_reinstate", reason: true, title: "Reinstate {name}?", text: "They can use ServiTrust again.", cta: "Reinstate" }
        : { label: "Suspend", act: p.role === "vendor" ? "vendor_suspend" : "user_suspend", reason: true, title: "Suspend {name}?", text: "They cannot book or take bookings until reinstated.", cta: "Suspend" }] : []),
    ],
  }));
  return (
    <AdminShell active="overview">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Admin overview</h1>
      <div className="g" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        {ST.map((s, i) => (
          <div key={labels[i]} className="c" data-sp={i === 0 ? "1" : undefined} style={{ background: s.bg, borderColor: s.bd, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, boxShadow: `0 8px 20px ${s.sh}` }}>
            <div><div className="m" style={{ color: "var(--ink-700)" }}>{labels[i]}</div><div className="s" style={{ color: s.fg }}>{nums[i].toLocaleString("en-NG")}</div></div>
            <span style={{ width: 44, height: 44, minWidth: 44, borderRadius: 12, background: s.ic, display: "grid", placeItems: "center", color: "var(--surface)" }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[i]}</svg>
            </span>
          </div>
        ))}
      </div>
      <div className="c"><h2 className="h2">Vendor verification queue</h2>
        {qrows.length ? <DataTable bare searchLabel="" placeholder="" noun="" sortKey="name" onAct={adminAct}
          cols={[{ key: "name", label: "Business" }, { key: "cat", label: "Category" }, { key: "sub", label: "Submitted" }]} rows={qrows} />
          : <p className="m" style={{ margin: 0 }}>No vendors are waiting for review.</p>}
        {qrows.length ? <p className="m" style={{ margin: "12px 0 0" }}><Link href="/admin/verification" style={{ textDecoration: "underline" }}>Open the whole queue</Link></p> : null}
      </div>
      <div className="c"><h2 className="h2">Manage users and vendors</h2>
        <DataTable bare searchLabel="" placeholder="" noun="" sortKey="name" onAct={adminAct}
          cols={[{ key: "name", label: "Name" }, { key: "role", label: "Role" }, { key: "status", label: "Status" }]} rows={prows} />
      </div>
      <div className="c"><h2 className="h2">Reports and disputes</h2>
        {(cases.data ?? []).length ? (cases.data ?? []).map((d) => (
          <p key={d.id as string} className="m" style={{ margin: "0 0 6px" }}>Booking #{d.booking_id as number}: {d.reason as string}. <Link href={`/admin/disputes?case=${d.id}`} style={{ textDecoration: "underline" }}>Review case</Link></p>
        )) : <p className="m" style={{ margin: 0 }}>No open reports. <Link href="/admin/disputes" style={{ textDecoration: "underline" }}>See all cases</Link></p>}
      </div>
    </AdminShell>
  );
}
