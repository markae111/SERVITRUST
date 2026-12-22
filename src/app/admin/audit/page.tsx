import { AdminShell } from "@/components/AdminShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { when } from "@/lib/bookings";

export const metadata = { title: "Audit log · ServiTrust" };

const LABEL: Record<string, string> = {
  vendor_approved: "Approved a vendor", vendor_rejected: "Sent a vendor back", vendor_approve: "Approved a vendor", vendor_reject: "Sent a vendor back", warranty_claim_resolved: "Resolved a warranty claim", vendor_suspend: "Suspended a vendor", vendor_reinstate: "Reinstated a vendor",
  user_suspend: "Suspended an account", user_reinstate: "Reinstated an account", dispute_resolved: "Resolved a dispute",
  payout_paid: "Payout sent", payout_failed: "Payout failed", payout_pending: "Payout reset", refund_refunded: "Refund sent", refund_failed: "Refund failed",
  vendor_cancelled_job: "Vendor cancelled a job",
};

export default async function AdminAudit() {
  await requireRole("admin");
  const supabase = await createClient();
  const [log, cron] = await Promise.all([
    supabase.from("audit_log").select("id, actor_id, action, target_type, target_id, detail, created_at").order("created_at", { ascending: false }).limit(100),
    supabase.rpc("admin_cron_status"),
  ]);
  const rows = log.data ?? [];
  const actors = [...new Set(rows.map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: ppl } = actors.length ? await supabase.from("profiles").select("id, full_name").in("id", actors) : { data: [] };
  const name = new Map((ppl ?? []).map((p) => [p.id, p.full_name || "No name"]));
  const jobs = (cron.data ?? []) as { job: string; schedule: string; last_status: string | null; last_run: string | null }[];
  return (
    <AdminShell>
      <h1 className="st-title">Audit log</h1>
      <p className="st-muted">Every admin action and money change is recorded here. It cannot be edited.</p>
      {log.error ? <div className="st-banner err" role="alert"><b>Could not load the log</b>Check your internet connection and refresh the page.</div> : null}
      <div className="st-card st-stack">
        {rows.length === 0 ? <p className="st-muted">Nothing recorded yet.</p> : null}
        {rows.map((r) => (
          <div key={r.id} className="st-stack" style={{ gap: 2, paddingBottom: 8, borderBottom: "1px solid var(--line)" }}>
            <b>{LABEL[r.action] ?? r.action}</b>
            <span className="st-muted">{when(r.created_at)} · {r.actor_id ? name.get(r.actor_id) ?? "Unknown" : "System"}{r.target_type ? ` · ${r.target_type} ${r.target_id ?? ""}` : ""}</span>
            {r.detail && Object.keys(r.detail as object).length ? <span className="st-muted">{Object.entries(r.detail as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v ?? "")}`).join(" · ")}</span> : null}
          </div>
        ))}
      </div>
      <div className="st-card st-stack">
        <h2 className="st-h3">Background jobs</h2>
        <p className="st-muted">These release payments after 24 hours and expire old requests. If this list is empty, turn on pg_cron in Supabase (Database, then Extensions).</p>
        {jobs.length === 0 ? <span className="st-tag warn">No scheduled jobs found</span> : null}
        {jobs.map((j) => <p key={j.job}><b>{j.job}</b> · {j.schedule} · last run {j.last_run ? when(j.last_run) : "never"} · {j.last_status ?? "no result yet"}</p>)}
      </div>
    </AdminShell>
  );
}
