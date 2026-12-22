import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { CUSTOMER_NAV } from "@/lib/nav";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";
import { BookingList } from "@/app/bookings/BookingList";

export const metadata = { title: "My bookings · ServiTrust" };

export default async function CustomerBookings() {
  const s = await requireRole("customer");
  const supabase = await createClient();
  const { data, error } = await supabase.from("bookings").select(BOOKING_COLS).eq("customer_id", s.id).order("created_at", { ascending: false }).limit(100);
  return (
    <AppShell title="Customer" name={s.fullName} items={CUSTOMER_NAV}>
      <h1 className="st-title">My bookings</h1>
      {error ? <div className="st-banner err" role="alert"><b>Could not load your bookings</b>Check your internet connection and refresh the page.</div> : null}
      <BookingList
        rows={(data ?? []) as Booking[]} role="customer" base="/customer/bookings"
        empty={!error ? (
          <div className="st-card st-stack">
            <p>You have not sent any offers yet.</p>
            <Link href="/vendors" className="st-btn st-primary">Find a vendor</Link>
          </div>
        ) : null}
      />
    </AppShell>
  );
}
