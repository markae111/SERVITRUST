import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { CUSTOMER_NAV } from "@/lib/nav";
import { BOOKING_COLS, isLapsed, type Booking } from "@/lib/bookings";
import { BookingView } from "@/app/bookings/BookingView";
import { ChatBox, CustomerActions } from "@/app/bookings/BookingActions";
import { PayButton } from "@/app/bookings/PayButton";
import { ConfirmJob, ReportProblem, ReviewForm } from "@/app/bookings/JobActions";
import { ProofGallery } from "@/app/bookings/ProofGallery";
import { WarrantyPanel } from "@/app/bookings/WarrantyPanel";
import { PAY_MESSAGES, isPayResult } from "@/lib/payments";

export const metadata = { title: "Booking · ServiTrust" };

export default async function CustomerBooking(props: PageProps<"/customer/bookings/[id]">) {
  const { id: raw } = await props.params;
  const sp = await props.searchParams;
  const payParam = Array.isArray(sp.pay) ? sp.pay[0] : sp.pay;
  const payMsg = isPayResult(payParam) ? PAY_MESSAGES[payParam] : null;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const s = await requireRole("customer");
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(BOOKING_COLS).eq("id", id).eq("customer_id", s.id).maybeSingle();
  if (!data) notFound();
  const b = data as Booking;
  const { data: v } = await supabase.from("vendors").select("business_name").eq("id", b.vendor_id).maybeSingle();
  const { data: myReview } = await supabase.from("reviews").select("rating, comment").eq("booking_id", b.id).maybeSingle();
  const expired = isLapsed(b);
  const chatOpen = ["agreed", "paid", "complete", "disputed"].includes(b.status);
  return (
    <AppShell title="Customer" name={s.fullName} items={CUSTOMER_NAV}>
      <p><Link href="/customer/bookings">← My bookings</Link></p>
      <BookingView b={b} role="customer" userId={s.id} title={v?.business_name ?? "Booking"}>
        {payMsg ? <div className={`st-banner ${payMsg.tone === "err" ? "err" : payMsg.tone}`} role="status"><b>{payMsg.title}</b>{payMsg.text}</div> : null}
        {b.status === "agreed" && !expired ? (
          <div className="st-card st-stack">
            <h2 className="st-h3">Pay to book this job</h2>
            <PayButton id={b.id} total={(b.agreed_price ?? 0) + (b.fee ?? 0)} />
          </div>
        ) : null}
        <CustomerActions id={b.id} status={b.status} expired={expired} />
        {b.status === "complete" ? (
          <div className="st-card st-stack"><h2 className="st-h3">Is the job done?</h2><ConfirmJob id={b.id} /></div>
        ) : null}
        {["paid", "complete", "released", "disputed", "refunded"].includes(b.status) ? <ProofGallery bookingId={b.id} /> : null}
        {b.status === "paid" || b.status === "complete" ? <ReportProblem id={b.id} role="customer" /> : null}
        <WarrantyPanel b={b} role="customer" />
        {(b.status === "complete" || b.status === "released") && !myReview ? <ReviewForm id={b.id} /> : null}
        {myReview ? <div className="st-card st-stack" style={{ gap: 4 }}><h2 className="st-h3">Your review</h2><b>{myReview.rating} out of 5</b>{myReview.comment ? <p>{myReview.comment}</p> : null}</div> : null}
        {chatOpen ? <div className="st-card st-stack"><h2 className="st-h3">Chat with the vendor</h2><ChatBox id={b.id} role="customer" /></div> : null}
        {expired || ["declined", "withdrawn", "expired"].includes(b.status) ? (
          <Link href={`/vendors/${b.vendor_id}`} className="st-btn st-outline">Send a new offer</Link>
        ) : null}
      </BookingView>
    </AppShell>
  );
}
