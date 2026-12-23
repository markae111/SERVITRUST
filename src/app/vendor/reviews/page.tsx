import Link from "next/link";
import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { Stars } from "@/components/cust/Stars";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ago, nowMs } from "@/lib/customer";
import { custShort } from "@/lib/vendor";
import { vReply } from "../jobs";

export const metadata = { title: "Reviews · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

export default async function VendorReviews(props: PageProps<"/vendor/reviews">) {
  const sp = await props.searchParams;
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked?p=Reviews");
  const supabase = await createClient();
  const { data } = await supabase.from("reviews").select("id, booking_id, customer_id, rating, comment, vendor_reply, created_at").eq("vendor_id", s.id).order("created_at", { ascending: false }).limit(200);
  const rows = data ?? [];
  const cids = [...new Set(rows.map((r) => r.customer_id as string))];
  const bids = rows.map((r) => r.booking_id as number);
  const [cn, bk] = await Promise.all([
    cids.length ? supabase.from("profiles").select("id, full_name").in("id", cids) : { data: [] },
    bids.length ? supabase.from("bookings").select("id, service_name").in("id", bids) : { data: [] },
  ]);
  const name = new Map((cn.data ?? []).map((c) => [c.id as string, custShort(c.full_name as string)]));
  const svc = new Map((bk.data ?? []).map((b) => [b.id as number, b.service_name as string]));
  const total = rows.length;
  const avg = total ? rows.reduce((a, r) => a + (r.rating as number), 0) / total : 0;
  const waiting = rows.filter((r) => !r.vendor_reply).length;
  const count = (n: number) => rows.filter((r) => r.rating === n).length;
  const replyId = one(sp.reply);
  const now = nowMs();
  const done = one(sp.done), err = one(sp.err);
  const stat = (label: string, value: string | number, first?: boolean) => <div className="c" data-sp={first ? "1" : undefined}><div><div className="m">{label}</div><div className="s">{value}</div></div><span></span></div>;
  return (
    <VendorShell active="reviews">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Reviews</h1>
      {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Not saved</b>{err}</div></div> : null}
      <div className="g" style={{ gridTemplateColumns: "repeat(3,1fr)" }}>{stat("Average rating", total ? avg.toFixed(1) : "-", true)}{stat("Total reviews", total)}{stat("Waiting for a reply", waiting)}</div>
      <div className="g" style={{ gridTemplateColumns: "1.6fr 1fr", alignItems: "start" }}>
        <div className="c"><h2 className="h2">Latest reviews</h2>
          {rows.length === 0 ? <p className="m" style={{ margin: 0 }}>No reviews yet. After a customer confirms a job, they can rate you here.</p> : null}
          {rows.slice(0, 15).map((r) => (
            <div key={r.id as string} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
              <div className="r" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                <span className="r"><b>{name.get(r.customer_id as string) ?? "Customer"}</b><Stars n={r.rating as number} /></span>
                <span className="m">{svc.get(r.booking_id as number) ?? "Job"} · {ago(r.created_at as string, now)}</span>
              </div>
              {r.comment ? <p className="m" style={{ margin: "6px 0" }}>{r.comment as string}</p> : null}
              {r.vendor_reply ? <p className="m" style={{ margin: "6px 0" }}><b>Your reply:</b> {r.vendor_reply as string}</p> : replyId === r.id ? (
                <form action={vReply} className="g" style={{ gap: 8 }}><input type="hidden" name="review_id" value={r.id as string} />
                  <label className="m">Your reply<textarea className="i" name="reply" rows={3} maxLength={2000} required /></label>
                  <div className="r"><button className="b p" type="submit">Post reply</button><Link className="o" href="/vendor/reviews" style={bt}>Cancel</Link></div></form>
              ) : <Link className="o" href={`/vendor/reviews?reply=${r.id}`} style={bt}>Reply</Link>}
            </div>
          ))}
        </div>
        <div className="c g"><h2 className="h2" style={{ margin: 0 }}>Rating breakdown</h2>
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n} className="r"><span className="m">{n} ★</span>
              <div style={{ flex: 1, height: 10, borderRadius: 6, background: "var(--line)", overflow: "hidden" }}><div style={{ width: `${total ? (count(n) / total) * 100 : 0}%`, height: "100%", background: "linear-gradient(90deg,#F2B632,var(--primary))" }}></div></div>
              <span className="m">{count(n)}</span></div>
          ))}
        </div>
      </div>
    </VendorShell>
  );
}
