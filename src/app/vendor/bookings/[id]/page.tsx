import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, isLapsed, type Booking } from "@/lib/bookings";
import { BookingView } from "@/app/bookings/BookingView";
import { ChatBox, VendorActions } from "@/app/bookings/BookingActions";

export const metadata = { title: "Booking · ServiTrust" };

export default async function VendorBooking(props: PageProps<"/vendor/bookings/[id]">) {
  const { id: raw } = await props.params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(BOOKING_COLS).eq("id", id).eq("vendor_id", s.id).maybeSingle();
  if (!data) notFound();
  const b = data as Booking;
  const expired = isLapsed(b);
  const chatOpen = ["agreed", "paid", "complete", "disputed"].includes(b.status);
  return (
    <VendorShell>
      <p><Link href="/vendor/bookings">← Bookings</Link></p>
      <BookingView b={b} role="vendor" userId={s.id} title={`Request #${b.id}`}>
        {b.status === "requested" ? <VendorActions id={b.id} offer={b.offer} expired={expired} /> : null}
        {chatOpen ? <div className="st-card st-stack"><h2 className="st-h3">Chat with the customer</h2><ChatBox id={b.id} role="vendor" /></div> : null}
      </BookingView>
    </VendorShell>
  );
}
