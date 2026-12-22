import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";
import { BookingList } from "@/app/bookings/BookingList";

export const metadata = { title: "Bookings · ServiTrust" };

export default async function VendorBookings() {
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  const supabase = await createClient();
  const { data, error } = await supabase.from("bookings").select(BOOKING_COLS).eq("vendor_id", s.id).order("created_at", { ascending: false }).limit(100);
  return (
    <VendorShell>
      <h1 className="st-title">Bookings</h1>
      <p className="st-muted">Customers send you an offer. Reply within 24 hours: accept it, suggest one different price, or decline.</p>
      {error ? <div className="st-banner err" role="alert"><b>Could not load your bookings</b>Check your internet connection and refresh the page.</div> : null}
      <BookingList
        rows={(data ?? []) as Booking[]} role="vendor" base="/vendor/bookings"
        empty={!error ? <div className="st-banner info" role="status"><b>No requests yet</b>New requests from customers will appear here.</div> : null}
      />
    </VendorShell>
  );
}
