import { AdminShell } from "@/components/AdminShell";
import { DataTable, type Row } from "@/components/admin/DataTable";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { monthYear, tagFor } from "@/lib/adminFmt";
import { adminAct } from "../ui";

export const metadata = { title: "Customers · ServiTrust" };

export default async function AdminCustomers() {
  await requireRole("admin");
  const { data, error } = await (await createClient()).rpc("admin_list_people", { p_role: "customer" });
  const people = (data ?? []) as { id: string; full_name: string; email: string; created_at: string; suspended: boolean; bookings: number }[];
  const rows: Row[] = people.map((p) => {
    const status = p.suspended ? "Suspended" : "Active";
    return {
      id: p.id, name: p.full_name, filter: status, search: `${p.full_name} ${p.email}`,
      cells: { name: <b>{p.full_name}</b>, email: p.email, joined: monthYear(p.created_at), bookings: Number(p.bookings), status: <span className={`t ${tagFor(status)}`}>{status}</span> },
      sort: { name: p.full_name, email: p.email, joined: p.created_at, bookings: Number(p.bookings), status },
      actions: [
        { label: "View", href: `/admin/bookings?q=${encodeURIComponent(p.full_name)}` },
        p.suspended
          ? { label: "Reinstate", act: "user_reinstate", primary: true, reason: true, title: "Reinstate {name}?", text: "They can sign in and book again.", cta: "Reinstate" }
          : { label: "Suspend", act: "user_suspend", reason: true, title: "Suspend {name}?", text: "They are signed out right away and cannot book until reinstated.", cta: "Suspend account" },
      ],
    };
  });
  return (
    <AdminShell active="customers">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Customers</h1>
      <div className="c g">
        {error ? <div className="banner err" role="alert"><div><b>Could not load customers</b>Check your internet connection and refresh the page.</div></div> : null}
        <DataTable searchLabel="Search customers" placeholder="Search by name or email" noun="customers" sortKey="name" selectable onAct={adminAct}
          filter={{ label: "Status", options: ["Active", "Suspended"] }}
          bulk={[
            { label: "Suspend selected", act: "user_suspend", reason: true, title: "Suspend {n} accounts?", text: "They are signed out right away and cannot book until reinstated.", cta: "Suspend accounts" },
            { label: "Reinstate selected", act: "user_reinstate", reason: true, title: "Reinstate {n} accounts?", text: "They can sign in and book again.", cta: "Reinstate accounts" },
          ]}
          cols={[{ key: "name", label: "Name", sort: true }, { key: "email", label: "Email", sort: true }, { key: "joined", label: "Joined", sort: true }, { key: "bookings", label: "Bookings", sort: true }, { key: "status", label: "Status", sort: true }]}
          rows={rows} />
      </div>
    </AdminShell>
  );
}
