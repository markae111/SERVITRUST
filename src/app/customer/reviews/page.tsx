import { nowMs } from "@/lib/customer";
import Link from "next/link";
import { CustomerShell } from "@/components/cust/CustomerShell";
import { ReviewForm } from "@/components/cust/ReviewForm";
import { Stars } from "@/components/cust/Stars";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { removeReview } from "../actions";

export const metadata = { title: "Reviews · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const DONE: Record<string, string> = { posted: "Thank you. Your review was posted.", edited: "Your review was updated.", deleted: "Your review was deleted." };

export default async function Reviews(props: PageProps<"/customer/reviews">) {
  const sp = await props.searchParams;
  const s = await requireRole("customer");
  const supabase = await createClient();
  const [rv, bk] = await Promise.all([
    supabase.from("reviews").select("id, booking_id, vendor_id, rating, comment, created_at").eq("customer_id", s.id).order("created_at", { ascending: false }),
    supabase.from("bookings").select("id, vendor_id, service_name, status, completed_at").eq("customer_id", s.id).in("status", ["complete", "released"]).order("created_at", { ascending: false }).limit(50),
  ]);
  const reviews = rv.data ?? [];
  const reviewed = new Set(reviews.map((r) => Number(r.booking_id)));
  const todo = (bk.data ?? []).filter((b) => !reviewed.has(Number(b.id)));
  const ids = [...new Set([...reviews.map((r) => r.vendor_id as string), ...todo.map((b) => b.vendor_id as string)])];
  const { data: vn } = ids.length ? await supabase.from("vendors").select("id, business_name").in("id", ids) : { data: [] };
  const name = new Map((vn ?? []).map((v) => [v.id as string, v.business_name as string]));
  const want = Number(one(sp.b));
  const target = todo.find((b) => Number(b.id) === want) ?? todo[0];
  const editId = one(sp.edit);
  const editing = reviews.find((r) => r.id === editId);
  const bookingOf = new Map((bk.data ?? []).map((b) => [Number(b.id), b]));
  const done = DONE[one(sp.done)];
  const err = one(sp.err);
  const canEdit = (iso: string) => nowMs() - new Date(iso).getTime() < 7 * 86400000;
  return (
    <CustomerShell active="reviews">
      <div style={{ flex: 1, padding: "32px 40px" }} className="g">
        <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Reviews</h1>
        {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
        {err ? <div className="banner err" role="alert"><div><b>Not done</b>{err}</div></div> : null}
        {editing ? (
          <div className="c g">
            <h2 className="h2" style={{ margin: 0 }}>Edit your review of {name.get(editing.vendor_id as string) ?? "the vendor"}</h2>
            <ReviewForm bookingId={Number(editing.booking_id)} userId={s.id} reviewId={editing.id as string} rating={editing.rating as number} comment={(editing.comment as string) ?? ""} label="Edit review" />
          </div>
        ) : target ? (
          <div className="c g">
            <h2 className="h2" style={{ margin: 0 }}>Review {name.get(target.vendor_id as string) ?? "the vendor"}</h2>
            <p className="m" style={{ margin: 0, fontSize: 14 }}>Booking #{target.id} · {target.service_name}. You can review each booking once. You can edit or delete your review for 7 days after posting.</p>
            <ReviewForm key={target.id as number} bookingId={Number(target.id)} userId={s.id} label="Review" />
            {todo.length > 1 ? <p className="m" style={{ margin: 0, fontSize: 13 }}>Also waiting for a review: {todo.filter((b) => b.id !== target.id).map((b, i) => <span key={b.id as number}>{i ? ", " : ""}<Link href={`/customer/reviews?b=${b.id}`} style={{ textDecoration: "underline" }}>#{b.id} {name.get(b.vendor_id as string)}</Link></span>)}</p> : null}
          </div>
        ) : (
          <div className="c"><p className="m" style={{ margin: 0 }}>Nothing to review right now. When a job is completed, you can rate the vendor here.</p></div>
        )}
        <div className="c">
          <h2 className="h2">Your past reviews</h2>
          {reviews.length ? (
            <table className="tb"><tbody>
              <tr><th>Vendor</th><th>Rating</th><th>Comment</th><th></th></tr>
              {reviews.map((r) => (
                <tr key={r.id as string}>
                  <td data-label="Vendor">{name.get(r.vendor_id as string) ?? "Vendor"}{bookingOf.get(Number(r.booking_id)) ? null : null}</td>
                  <td data-label="Rating"><Stars n={r.rating as number} /></td>
                  <td data-label="Comment">{(r.comment as string) || "-"}</td>
                  <td data-label="">
                    {canEdit(r.created_at as string) ? (
                      <div className="r" style={{ gap: 8 }}>
                        <Link className="o" href={`/customer/reviews?edit=${r.id}`} style={{ textDecoration: "none" }}>Edit</Link>
                        <form action={removeReview}><input type="hidden" name="review_id" value={r.id as string} /><button className="o" type="submit">Delete</button></form>
                      </div>
                    ) : <span className="m" style={{ fontSize: 13 }}>Locked after 7 days</span>}
                  </td>
                </tr>
              ))}
            </tbody></table>
          ) : <p className="m" style={{ margin: 0 }}>You have not posted any reviews yet.</p>}
        </div>
      </div>
    </CustomerShell>
  );
}
