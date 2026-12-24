import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { RoleSelect } from "@/components/admin/RoleSelect";
import { requireAdminCan, ROLE_LABEL, type AdminRole } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { dmy } from "@/lib/adminFmt";
import { inviteAdmin } from "../manage";
import { FormMemory } from "@/components/FormMemory";

export const metadata = { title: "Roles and permissions · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const PERMS: [string, boolean[]][] = [
  ["View customers and vendors", [true, true, true, true]],
  ["Approve or reject vendor verification", [true, true, false, false]],
  ["Suspend or reinstate accounts", [true, false, true, false]],
  ["Resolve disputes", [true, false, true, false]],
  ["Release or refund held payments", [true, false, false, true]],
  ["Edit categories and platform settings", [true, false, false, false]],
  ["Manage admins and roles", [true, false, false, false]],
  ["View the audit log", [true, false, false, true]],
];

export default async function AdminRoles(props: PageProps<"/admin/roles">) {
  const sp = await props.searchParams;
  const { s } = await requireAdminCan("roles");
  const { data } = await (await createClient()).rpc("admin_list_admins");
  const admins = (data ?? []) as { id: string; full_name: string; email: string; admin_role: AdminRole; is_owner: boolean; suspended: boolean; last_sign_in_at: string | null; confirmed: boolean }[];
  const invite = one(sp.invite) === "1", done = one(sp.done), err = one(sp.err);
  return (
    <AdminShell active="roles">
      <div className="r" style={{ justifyContent: "space-between" }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Roles and permissions</h1>
        <Link className="b p" href={invite ? "/admin/roles" : "/admin/roles?invite=1"} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Invite admin</Link></div>
      {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Not done</b>{err}</div></div> : null}
      {invite ? (
        <form action={inviteAdmin} className="c g"><FormMemory id="invite" /><h2 className="h2">Invite an admin</h2>
          <div className="g">
            <label className="m">Email address<input className="i" name="email" type="email" placeholder="name@servitrust.example" required /></label>
            <label className="m">Role<select className="i" name="role" defaultValue="Verifier"><option>Verifier</option><option>Support agent</option><option>Finance</option><option>Super admin</option></select></label>
          </div>
          <div className="r"><button className="b p" type="submit">Send invite</button><Link className="o" href="/admin/roles" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Cancel</Link></div>
        </form>
      ) : null}
      <div className="c g"><h2 className="h2">Admin accounts</h2>
        <div><table className="tb"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Last active</th><th scope="col">Status</th></tr></thead>
          <tbody>{admins.map((a) => {
            const status = a.suspended ? ["Suspended", "t-no"] : a.confirmed ? ["Active", "t-ok"] : ["Invited", "t-warn"];
            return (
              <tr key={a.id}>
                <td><b>{a.full_name}</b></td><td>{a.email}</td>
                <td>{a.is_owner ? <span className="t t-info">Owner</span> : a.id === s.id ? <span>{ROLE_LABEL[a.admin_role]}</span> : <RoleSelect user={a.id} name={a.full_name} value={ROLE_LABEL[a.admin_role]} />}</td>
                <td>{a.last_sign_in_at ? dmy(a.last_sign_in_at) : "Not yet"}</td><td><span className={`t ${status[1]}`}>{status[0]}</span></td>
              </tr>
            );
          })}</tbody></table></div>
      </div>
      <div className="c g"><h2 className="h2">What each role can do</h2>
        <div><table className="tb"><thead><tr><th scope="col">Permission</th><th scope="col">Super admin</th><th scope="col">Verifier</th><th scope="col">Support agent</th><th scope="col">Finance</th></tr></thead>
          <tbody>{PERMS.map(([p, v]) => (
            <tr key={p}><th scope="row">{p}</th>{v.map((on, i) => <td key={i}>{on ? <span className="t t-ok">Allowed</span> : <><span className="m" aria-hidden="true">—</span><span className="sr-only">Not allowed</span></>}</td>)}</tr>
          ))}</tbody></table></div>
        <p className="m">Only a Super admin can change roles. Every role change is recorded in the <Link href="/admin/audit" style={{ textDecoration: "underline" }}>Audit log</Link>.</p>
      </div>
    </AdminShell>
  );
}
