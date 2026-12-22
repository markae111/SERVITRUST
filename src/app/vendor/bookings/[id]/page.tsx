import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, isLapsed, type Booking } from "@/lib/bookings";
import { BookingView } from "@/app/bookings/BookingView";
import { ChatBox, VendorActions } from "@/app/bookings/BookingActions";
import { ProofUploader, ReportProblem, VendorJobActions } from "@/app/bookings/JobActions";
import { ProofGallery } from "@/app/bookings/ProofGallery";
import { WarrantyPanel } from "@/app/bookings/WarrantyPanel";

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
        <VendorJobActions id={b.id} status={b.status} arrived={!!b.arrived_at} />
        {b.status === "paid" || b.status === "complete" ? <ProofUploader id={b.id} userId={s.id} /> : null}
        {["paid", "complete", "released", "disputed", "refunded"].includes(b.status) ? <ProofGallery bookingId={b.id} /> : null}
        {b.status === "paid" || b.status === "complete" ? <ReportProblem id={b.id} role="vendor" /> : null}
        <WarrantyPanel b={b} role="vendor" />
        {chatOpen ? <div className="st-card st-stack"><h2 className="st-h3">Chat with the customer</h2><ChatBox id={b.id} role="vendor" /></div> : null}
      </BookingView>
    </VendorShell>
  );
}
