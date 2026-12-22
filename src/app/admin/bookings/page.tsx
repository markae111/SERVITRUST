import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { adminStatus, adminTone, when } from "@/lib/bookings";

export const metadata = { title: "Bookings · ServiTrust" };

const STATUSES = ["requested", "quoted", "agreed", "paid", "complete", "released", "disputed", "refunded", "declined", "withdrawn", "expired"];

export default async function AdminBookings(props: PageProps<"/admin/bookings">) {
  await requireRole("admin");
  const sp = await props.searchParams;
  const raw = Array.isArray(sp.status) ? sp.status[0] : sp.status;
  const status = raw && STATUSES.includes(raw) ? raw : "";
  const supabase = await createClient();
  let q = supabase.from("bookings").select("id, service_name, status, agreed_price, offer, scheduled_for, created_at").order("created_at", { ascending: false }).limit(100);
  if (status) q = q.eq("status", status);
  const { data, error } = await q;
  const rows = data ?? [];
  return (
    <AdminShell>
      <h1 className="st-title">Bookings</h1>
      <div className="st-row" style={{ flexWrap: "wrap" }}>
        <Link href="/admin/bookings" className={`st-btn ${!status ? "st-primary" : "st-outline"}`}>All</Link>
        {STATUSES.map((s) => <Link key={s} href={`/admin/bookings?status=${s}`} className={`st-btn ${status === s ? "st-primary" : "st-outline"}`}>{adminStatus(s)}</Link>)}
      </div>
      {error ? <div className="st-banner err" role="alert"><b>Could not load bookings</b>Check your internet connection and refresh the page.</div> : null}
      {rows.length === 0 && !error ? <div className="st-banner info" role="status"><b>No bookings</b>Nothing matches this filter.</div> : null}
      <div className="st-stack">
        {rows.map((b) => (
          <Link key={b.id} href={`/admin/bookings/${b.id}`} className="st-card st-stack" style={{ gap: 4, textDecoration: "none", color: "inherit" }}>
            <div className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <h2 className="st-h3">{b.service_name} · #{b.id}</h2>
              <span className={`st-tag ${adminTone(b.status)}`}>{adminStatus(b.status)}</span>
            </div>
            <p className="st-muted">{when(b.scheduled_for)} · {naira(b.agreed_price ?? b.offer)}</p>
          </Link>
        ))}
      </div>
    </AdminShell>
  );
}
