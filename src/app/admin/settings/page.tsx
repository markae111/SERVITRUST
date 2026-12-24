import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireAdminCan } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { saveSettings } from "../manage";
import { FormMemory } from "@/components/FormMemory";

export const metadata = { title: "Settings · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const lk = { textDecoration: "none", display: "inline-flex", alignItems: "center" } as const;

export default async function AdminSettings(props: PageProps<"/admin/settings">) {
  const sp = await props.searchParams;
  await requireAdminCan("settings");
  const { data } = await (await createClient()).from("settings").select("key, value");
  const s = new Map((data ?? []).map((r) => [r.key as string, r.value as string]));
  const val = (k: string, d: string) => s.get(k) ?? d;
  const on = (k: string, d = "true") => val(k, d) === "true";
  const done = one(sp.done), err = one(sp.err);
  const save = <div><button className="b p" type="submit">Save settings</button></div>;
  return (
    <AdminShell active="settings">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Platform settings</h1>
      {done ? <div className="banner ok" role="status"><div><b>Saved</b>{done}</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Not saved</b>{err}</div></div> : null}
      <form action={saveSettings} className="g"><FormMemory id="settings" />
        <div className="c g"><h2 className="h2">Fees and policies</h2>
          <div className="g">
            <label className="m">Platform fee (%)<input className="i" name="service_fee_percent" inputMode="numeric" defaultValue={val("service_fee_percent", "10")} /></label>
            <label className="m">Free cancellation window (hours)<input className="i" name="free_cancel_hours" inputMode="numeric" defaultValue={val("free_cancel_hours", "24")} /></label>
            <label className="m">Auto-release payment after the vendor marks a job complete (hours)<input className="i" name="auto_release_hours" inputMode="numeric" defaultValue={val("auto_release_hours", "24")} /></label>
          </div>
          <label className="m"><input type="checkbox" name="pay_card" defaultChecked={on("pay_card")} /> Card payments</label>
          <label className="m"><input type="checkbox" name="pay_transfer" defaultChecked={on("pay_transfer")} /> Bank transfer</label>
          {save}
        </div>
        <div className="c g"><h2 className="h2">Admin accounts and roles</h2>
          <p className="m">Add admins and control what each role is allowed to do. Changes are recorded in the audit log.</p>
          <div className="r"><Link className="o" href="/admin/roles" style={lk}>Manage roles and permissions</Link><Link className="o" href="/admin/audit" style={lk}>Open audit log</Link></div>
        </div>
        <div className="g">
          <div className="c g"><h2 className="h2">Email notifications to admins</h2>
            <label className="m"><input type="checkbox" name="notify_admin_vendors" defaultChecked={on("notify_admin_vendors")} /> New vendor sign-ups</label>
            <label className="m"><input type="checkbox" name="notify_admin_disputes" defaultChecked={on("notify_admin_disputes")} /> New disputes</label>
            <label className="m"><input type="checkbox" name="notify_admin_payouts" defaultChecked={on("notify_admin_payouts", "false")} /> Payout requests</label>
          </div>
          <div className="c g"><h2 className="h2">Service areas</h2>
            <label className="m"><input type="checkbox" name="area_benin" defaultChecked={on("area_benin")} /> Benin City, Edo State</label>
            <label className="m"><input type="checkbox" name="area_lagos" defaultChecked={on("area_lagos")} /> Lagos</label>
            <label className="m"><input type="checkbox" disabled /> More cities (later)</label>
          </div>
        </div>
        <div className="c g"><h2 className="h2">Cancellation and refund policy</h2>
          <label className="m">Policy text shown to customers<textarea className="i" name="cancel_policy" rows={4} defaultValue={val("cancel_policy", "")} /></label>
          {save}
        </div>
      </form>
    </AdminShell>
  );
}
