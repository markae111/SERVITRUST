import { AdminShell } from "@/components/AdminShell";
import { DataTable, type Row } from "@/components/admin/DataTable";
import { ExportCsv } from "@/components/admin/ExportCsv";
import { requireAdminCan } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { dmyTime } from "@/lib/adminFmt";

export const metadata = { title: "Audit log · ServiTrust" };

type Entry = { id: string; created_at: string; actor_name: string; action: string; target_type: string | null; target_id: string | null; detail: Record<string, unknown> | null };
const LABEL: Record<string, [string, string]> = {
  vendor_approve: ["Vendor approved", "t-ok"], vendor_reject: ["Vendor rejected", "t-no"],
  user_suspend: ["Account suspended", "t-no"], vendor_suspend: ["Account suspended", "t-no"],
  user_reinstate: ["Account reinstated", "t-ok"], vendor_reinstate: ["Account reinstated", "t-ok"],
  dispute_resolved: ["Dispute resolved", "t-info"], warranty_claim_resolved: ["Dispute resolved", "t-info"],
  refund_refunded: ["Payment refunded", "t-info"], payout_paid: ["Payment released", "t-ok"],
  role_changed: ["Role changed", "t-warn"], admin_invited: ["Role changed", "t-warn"], setting_changed: ["Setting changed", "t-warn"],
  category_edited: ["Category edited", "t-info"], category_added: ["Category edited", "t-info"],
};
const SETTING: Record<string, string> = { service_fee_percent: "Platform fee", free_cancel_hours: "Free cancellation window", auto_release_hours: "Auto-release window", pay_card: "Card payments", pay_transfer: "Bank transfer", cancel_policy: "Cancellation policy", notify_admin_vendors: "Admin emails: vendors", notify_admin_disputes: "Admin emails: disputes", notify_admin_payouts: "Admin emails: payouts", area_benin: "Service area: Benin City", area_lagos: "Service area: Lagos" };
const RL: Record<string, string> = { super_admin: "Super admin", verifier: "Verifier", support: "Support agent", finance: "Finance" };

export default async function AdminAudit() {
  await requireAdminCan("audit");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_audit_list", { p_limit: 300 });
  const log = (data ?? []) as Entry[];
  const pids = [...new Set(log.filter((l) => ["vendor", "user", "admin"].includes(l.target_type ?? "")).map((l) => l.target_id as string))];
  const { data: names } = pids.length ? await supabase.from("profiles").select("id, full_name").in("id", pids) : { data: [] };
  const nm = new Map((names ?? []).map((n) => [n.id as string, n.full_name as string]));
  const vn = pids.length ? await supabase.from("vendors").select("id, business_name").in("id", pids) : { data: [] };
  for (const v of vn.data ?? []) nm.set(v.id as string, v.business_name as string);

  const rows: Row[] = log.map((l) => {
    const d = l.detail ?? {};
    const [label, cls] = LABEL[l.action] ?? [l.action.replace(/_/g, " "), "t-info"];
    let target = l.target_id ?? "";
    if (l.target_type === "booking") target = `Booking #${l.target_id}`;
    else if (l.target_type === "dispute") target = `Booking #${d.booking ?? ""}`;
    else if (l.target_type === "setting") target = SETTING[l.target_id ?? ""] ?? (l.target_id ?? "");
    else if (l.target_type === "category") target = String(d.name ?? `Category ${l.target_id}`);
    else if (nm.get(l.target_id ?? "")) target = nm.get(l.target_id ?? "") as string;
    else if (d.name) target = String(d.name);
    let reason = String(d.reason ?? d.note ?? "");
    if (l.action === "role_changed") reason = `Moved from ${RL[String(d.from)] ?? d.from} to ${RL[String(d.to)] ?? d.to}.`;
    if (l.action === "admin_invited") reason = `Invited as ${RL[String(d.to)] ?? d.to}.`;
    if (l.action === "setting_changed") reason = l.target_id === "cancel_policy" ? "Policy text updated." : `Changed from ${d.from ?? "not set"} to ${d.to}${l.target_id === "service_fee_percent" ? "%" : ""}.`;
    if (l.action === "dispute_resolved") reason = `${d.outcome === "refund_customer" ? "Refunded to customer" : "Released to vendor"}. ${String(d.note ?? "")}`.trim();
    if (l.action === "refund_refunded" || l.action === "payout_paid") reason = `Reference ${d.reference ?? ""}`;
    void naira;
    return {
      id: l.id, name: target, filter: label, search: `${l.actor_name} ${target} ${reason}`,
      cells: { time: dmyTime(l.created_at), admin: l.actor_name, action: <span className={`t ${cls}`}>{label}</span>, target: <b>{target}</b>, reason },
      sort: { time: l.created_at, admin: l.actor_name, action: label },
    };
  });
  const csv = rows.map((r) => [String(r.cells.time), String(r.cells.admin), String((r.filter as string) ?? ""), r.name, String(r.cells.reason)]);
  return (
    <AdminShell active="audit">
      <div className="r" style={{ justifyContent: "space-between" }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Audit log</h1><ExportCsv rows={csv} /></div>
      <p className="m">A permanent record of who did what. Entries cannot be edited or deleted.</p>
      <div className="c g">
        {error ? <div className="banner err" role="alert"><div><b>Could not load the audit log</b>Check your internet connection and refresh the page.</div></div> : null}
        <DataTable searchLabel="Search the audit log" placeholder="Search by admin, target or reason" noun="recent entries" sortKey="time" dir={-1}
          filter={{ label: "Action", options: ["Vendor approved", "Vendor rejected", "Account suspended", "Account reinstated", "Dispute resolved", "Payment refunded", "Role changed", "Setting changed", "Category edited"] }}
          cols={[{ key: "time", label: "When", sort: true }, { key: "admin", label: "Admin", sort: true }, { key: "action", label: "Action", sort: true }, { key: "target", label: "Target" }, { key: "reason", label: "Reason" }]} rows={rows} />
      </div>
    </AdminShell>
  );
}
