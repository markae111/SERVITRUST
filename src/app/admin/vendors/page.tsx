import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { SuspendForm } from "../AdminForms";

export const metadata = { title: "Vendors · ServiTrust" };

type V = { id: string; business_name: string; city: string | null; status: string; suspended: boolean; created_at: string };
const FILTERS = [["", "All"], ["approved", "Approved"], ["pending", "Pending"], ["rejected", "Sent back"]] as const;

export default async function AdminVendors(props: PageProps<"/admin/vendors">) {
  await requireRole("admin");
  const sp = await props.searchParams;
  const raw = Array.isArray(sp.status) ? sp.status[0] : sp.status;
  const status = FILTERS.some(([v]) => v && v === raw) ? raw : "";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_vendors", { p_status: status || null });
  const rows = (data ?? []) as V[];
  return (
    <AdminShell>
      <h1 className="st-title">Vendors</h1>
      <div className="st-row" style={{ flexWrap: "wrap" }}>
        {FILTERS.map(([v, label]) => (
          <Link key={v} href={v ? `/admin/vendors?status=${v}` : "/admin/vendors"} className={`st-btn ${status === v ? "st-primary" : "st-outline"}`} aria-current={status === v ? "page" : undefined}>{label}</Link>
        ))}
      </div>
      {error ? <div className="st-banner err" role="alert"><b>Could not load vendors</b>Check your internet connection and refresh the page.</div> : null}
      {rows.length === 0 && !error ? <div className="st-banner info" role="status"><b>No vendors</b>Nothing matches this filter.</div> : null}
      <div className="st-stack">
        {rows.map((v) => (
          <div key={v.id} className="st-card st-stack">
            <div className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <h2 className="st-h3">{v.business_name}</h2>
              <span className={`st-tag ${v.suspended ? "no" : v.status === "approved" ? "ok" : v.status === "pending" ? "warn" : "no"}`}>
                {v.suspended ? "Suspended" : v.status === "approved" ? "Approved" : v.status === "pending" ? "Pending" : "Sent back"}
              </span>
            </div>
            <p className="st-muted">{v.city || "No city"} · joined {new Date(v.created_at).toLocaleDateString("en-NG")}</p>
            <div className="st-row" style={{ flexWrap: "wrap", gap: 16 }}>
              {v.status === "approved" && !v.suspended ? <Link href={`/vendors/${v.id}`}>View public profile</Link> : null}
              {v.suspended ? <SuspendForm kind="vendor" id={v.id} suspended /> : v.status === "approved" ? <SuspendForm kind="vendor" id={v.id} suspended={false} /> : null}
            </div>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
