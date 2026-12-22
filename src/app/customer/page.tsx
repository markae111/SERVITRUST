import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { CUSTOMER_NAV } from "@/lib/nav";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";
import { BookingList } from "@/app/bookings/BookingList";

export const metadata = { title: "Home · ServiTrust" };

export default async function CustomerHome() {
  const s = await requireRole("customer");
  const supabase = await createClient();
  const [bk, un] = await Promise.all([
    supabase.from("bookings").select(BOOKING_COLS).eq("customer_id", s.id).order("created_at", { ascending: false }).limit(3),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", s.id).eq("read", false),
  ]);
  const rows = (bk.data ?? []) as Booking[];
  return (
    <AppShell title="Customer" name={s.fullName} items={CUSTOMER_NAV}>
      <h1 className="st-title">Welcome, {s.fullName.split(" ")[0] || "there"}</h1>
      {(un.count ?? 0) > 0 ? (
        <div className="st-banner info" role="status"><b>{un.count} new update{un.count === 1 ? "" : "s"}</b><Link href="/customer/notifications">Read your notifications</Link></div>
      ) : null}
      <div className="st-card st-stack">
        <h2 className="st-h3">Need something done?</h2>
        <p>Find a verified vendor, compare prices and Trust Scores, then send your offer.</p>
        <div><Link href="/vendors" className="st-btn st-primary">Find a vendor</Link></div>
      </div>
      <div className="st-card st-stack">
        <h2 className="st-h3">How it works</h2>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          <li>Pick a vendor and send an offer.</li>
          <li>The vendor accepts, suggests one price, or declines.</li>
          <li>Pay the agreed price plus a small fee. ServiTrust holds it.</li>
          <li>When the job is done, confirm it. Then the vendor is paid.</li>
        </ol>
      </div>
      {rows.length ? (
        <>
          <div className="st-row" style={{ justifyContent: "space-between" }}>
            <h2 className="st-title">Recent bookings</h2><Link href="/customer/bookings">See all</Link>
          </div>
          <BookingList rows={rows} role="customer" base="/customer/bookings" empty={null} />
        </>
      ) : null}
    </AppShell>
  );
}
