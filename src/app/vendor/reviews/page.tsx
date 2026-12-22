import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { when } from "@/lib/bookings";
import { ReplyForm } from "@/app/bookings/JobActions";

export const metadata = { title: "Reviews · ServiTrust" };

export default async function VendorReviews() {
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  const supabase = await createClient();
  const { data, error } = await supabase.from("reviews").select("id, rating, comment, vendor_reply, created_at").eq("vendor_id", s.id).order("created_at", { ascending: false }).limit(50);
  const rows = data ?? [];
  return (
    <VendorShell>
      <h1 className="st-title">Reviews</h1>
      {error ? <div className="st-banner err" role="alert"><b>Could not load your reviews</b>Check your internet connection and refresh the page.</div> : null}
      {rows.length === 0 && !error ? <div className="st-banner info" role="status"><b>No reviews yet</b>Customers can review you after a job is done.</div> : null}
      <div className="st-stack">
        {rows.map((r) => (
          <div key={r.id} className="st-card st-stack" style={{ gap: 6 }}>
            <b>{r.rating} out of 5</b>
            {r.comment ? <p>{r.comment}</p> : <p className="st-muted">No comment.</p>}
            <span className="st-muted">{when(r.created_at)}</span>
            {r.vendor_reply ? <p><b>Your reply:</b> {r.vendor_reply}</p> : <ReplyForm reviewId={r.id} />}
          </div>
        ))}
      </div>
    </VendorShell>
  );
}
