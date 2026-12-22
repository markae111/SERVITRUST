import { AdminShell } from "@/components/AdminShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SuspendForm } from "../AdminForms";

export const metadata = { title: "People · ServiTrust" };

type P = { id: string; role: string; full_name: string | null; suspended: boolean; created_at: string };

export default async function AdminUsers(props: PageProps<"/admin/users">) {
  await requireRole("admin");
  const sp = await props.searchParams;
  const q = (Array.isArray(sp.q) ? sp.q[0] : sp.q ?? "").replace(/[%,()*\\]/g, " ").trim().slice(0, 60);

  // Emails live in the sign-in system, so they are read with the secret key (server only).
  const emails = new Map<string, string>();
  let emailNote = "";
  if (process.env.SUPABASE_SECRET_KEY) {
    const { data } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 1000 });
    for (const u of data?.users ?? []) emails.set(u.id, u.email ?? "");
  } else emailNote = "Add SUPABASE_SECRET_KEY to .env.local to see email addresses.";

  const supabase = await createClient();
  let query = supabase.from("profiles").select("id, role, full_name, suspended, created_at").order("created_at", { ascending: false }).limit(100);
  if (q) {
    const ids = [...emails].filter(([, e]) => e.toLowerCase().includes(q.toLowerCase())).map(([id]) => id);
    query = query.or(`full_name.ilike.%${q}%${ids.length ? `,id.in.(${ids.join(",")})` : ""}`);
  }
  const { data, error } = await query;
  const rows = (data ?? []) as P[];

  return (
    <AdminShell>
      <h1 className="st-title">People</h1>
      <form method="get" className="st-row" role="search" style={{ alignItems: "flex-end", flexWrap: "wrap" }}>
        <label className="st-field" htmlFor="u-q" style={{ minWidth: 260 }}>Search by name or email
          <input id="u-q" name="q" defaultValue={q} className="st-input" />
        </label>
        <button type="submit" className="st-btn st-primary">Search</button>
      </form>
      {emailNote ? <div className="st-banner info" role="note"><b>Emails hidden</b>{emailNote}</div> : null}
      {error ? <div className="st-banner err" role="alert"><b>Could not load people</b>Check your internet connection and refresh the page.</div> : null}
      {rows.length === 0 && !error ? <div className="st-banner info" role="status"><b>Nobody found</b>Try a different name or email.</div> : null}
      <div className="st-stack">
        {rows.map((p) => (
          <div key={p.id} className="st-card st-stack" style={{ gap: 6 }}>
            <div className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <h2 className="st-h3">{p.full_name || "No name"}</h2>
              <span className={`st-tag ${p.suspended ? "no" : "ok"}`}>{p.suspended ? "Suspended" : "Active"}</span>
            </div>
            <p className="st-muted">{p.role === "admin" ? "Admin" : p.role === "vendor" ? "Vendor" : "Customer"} · {emails.get(p.id) || "email hidden"} · joined {new Date(p.created_at).toLocaleDateString("en-NG")}</p>
            {p.role !== "admin" ? <SuspendForm kind="user" id={p.id} suspended={p.suspended} /> : null}
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
