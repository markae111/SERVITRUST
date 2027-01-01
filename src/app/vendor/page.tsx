import Link from "next/link";
import "../prototype.css";
import { VendorShell } from "@/components/VendorShell";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { getVendorState, requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";
import { custShort, hoursText, vendStatus } from "@/lib/vendor";
import { nowMs, whenUi, ago } from "@/lib/customer";
import { naira } from "@/lib/format";
import { vComplete } from "./jobs";

export const metadata = { title: "Vendor dashboard · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const ICO = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

export default async function VendorOverview(props: PageProps<"/vendor">) {
  const sp = await props.searchParams;
  const [s, v] = await Promise.all([requireRole("vendor"), getVendorState()]);

  // Waiting for approval: the "Thanks, your application is in" page.
  if (v.exists && v.status === "pending" && v.submittedAt && !v.suspended) {
    const supabase = await createClient();
    const { data: me } = await supabase.from("vendors").select("business_name, state, areas, city, category_id").eq("id", s.id).maybeSingle();
    const { data: cat } = me?.category_id ? await supabase.from("categories").select("name").eq("id", me.category_id).maybeSingle() : { data: null };
    return (
      <ProtoShell>
        <div className="w">
          <div className="c g" style={{ maxWidth: 760, margin: "0 auto" }}>
            <div><span className="t t-warn">Pending approval</span><h1 className="h2" style={{ margin: "8px 0 0", fontSize: 28 }}>Thanks, your application is in</h1></div>
            <p className="m" style={{ margin: 0 }}>We check every vendor before they appear in search, so customers can trust who they book. This usually takes 1 to 2 working days.</p>
            <ol className="steps" aria-label="Application progress"><li className="done"><span>Submitted</span></li><li className="now"><span>Under review</span></li><li><span>Approved and live</span></li></ol>
            <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
              <h2 className="h2" style={{ margin: 0 }}>Your application</h2>
              <div className="g" style={{ gridTemplateColumns: "auto 1fr", columnGap: 24, rowGap: 6 }}>
                <span className="m">Business</span><b>{me?.business_name ?? "-"}</b>
                <span className="m">Category</span><b>{cat?.name ?? "-"}</b>
                <span className="m">Service area</span><b>{[(me?.areas as string[] | null)?.join(", "), me?.city, me?.state].filter(Boolean).join(", ") || "-"}</b>
                <span className="m">Submitted</span><b>{whenUi(v.submittedAt)}</b>
              </div>
            </div>
            <div><h2 className="h2" style={{ margin: "0 0 6px" }}>What happens next</h2>
              <ul className="m" style={{ margin: 0 }}><li>An admin checks your ID and licence.</li><li>You get an in-app notification when you are approved or if we need something more.</li><li>If a document is unclear, you can upload it again from Profile and verification.</li></ul></div>
            <div className="banner info"><div><b>You will not appear in search yet</b>Customers can only find and book you after approval. You can set up your services and hours meanwhile.</div></div>
            <div className="r"><Link className="b" href="/vendor/profile" style={bt}>Check verification status</Link><Link className="o" href="/vendor/profile" style={bt}>Edit my profile</Link><Link className="o" href="/" style={bt}>Back to home</Link></div>
          </div>
        </div>
      </ProtoShell>
    );
  }

  // Other states before going live.
  if (!v.exists || v.suspended || v.status !== "approved") {
    const t = !v.exists
      ? { tag: "Profile not started", cls: "t-warn", h: "Set up your vendor profile", p: "Add your business details and a photo of your ID. An admin checks them before you appear in search.", cta: "Start your profile" }
      : v.suspended
        ? { tag: "Suspended", cls: "t-no", h: "Your vendor business is suspended", p: `You do not appear in search and cannot receive bookings.${v.suspensionReason ? ` Reason: ${v.suspensionReason}` : ""}`, cta: "" }
        : v.status === "rejected"
          ? { tag: "Needs changes", cls: "t-no", h: "Your application needs changes", p: `Reason from the admin: ${v.rejectionReason || "No reason was given."}`, cta: "Update and resubmit" }
          : { tag: "Not submitted", cls: "t-warn", h: "Finish your application", p: "Complete your profile, upload your ID, then submit it for review.", cta: "Continue" };
    return (
      <VendorShell active="overview">
        <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Vendor dashboard</h1>
        <div className="c g" style={{ maxWidth: 640 }}>
          <div><span className={`t ${t.cls}`}>{t.tag}</span></div>
          <h2 className="h2" style={{ margin: 0 }}>{t.h}</h2>
          <p className="m" style={{ margin: 0 }}>{t.p}</p>
          {t.cta ? <div className="r"><Link className="b p" href="/vendor/profile" style={bt}>{t.cta}</Link></div> : null}
        </div>
      </VendorShell>
    );
  }

  const supabase = await createClient();
  const now = nowMs();
  const [bk, hrs, rt, rv, hist] = await Promise.all([
    supabase.from("bookings").select(BOOKING_COLS).eq("vendor_id", s.id).order("created_at", { ascending: false }).limit(200),
    supabase.from("vendor_hours").select("weekday, opens, closes").eq("vendor_id", s.id),
    supabase.from("vendor_ratings").select("avg_rating, review_count").eq("vendor_id", s.id).maybeSingle(),
    supabase.from("reviews").select("id, customer_id, rating, comment, vendor_reply, created_at").eq("vendor_id", s.id).order("created_at", { ascending: false }).limit(1),
    supabase.from("bookings").select("id, service_name, released_at, agreed_price, confirm_by").eq("vendor_id", s.id).eq("status", "released").order("released_at", { ascending: false }).limit(5),
  ]);
  const rows = (bk.data ?? []) as Booking[];
  const histRows = hist.data ?? [];
  const hids = histRows.map((h) => h.id as number);
  const custIds = [...new Set([...rows.map((b) => b.customer_id), ...(rv.data ?? []).map((r) => r.customer_id as string)])];
  const [{ data: pr }, { data: cn }] = await Promise.all([
    hids.length ? supabase.from("booking_proofs").select("booking_id, kind").in("booking_id", hids) : Promise.resolve({ data: [] as { booking_id: number; kind: string }[] }),
    custIds.length ? supabase.from("profiles").select("id, full_name").in("id", custIds) : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
  ]);
  const name = new Map((cn ?? []).map((c) => [c.id as string, custShort(c.full_name as string)]));
  const newReq = rows.filter((b) => vendStatus(b, now).group === "new");
  const upcoming = rows.filter((b) => ["agreed", "paid"].includes(b.status));
  const lagos = new Date(now + 3600000);
  const ym = lagos.toISOString().slice(0, 7);
  const earned = rows.filter((b) => b.status === "released" && b.released_at && new Date(new Date(b.released_at).getTime() + 3600000).toISOString().slice(0, 7) === ym).reduce((a, b) => a + (b.agreed_price ?? 0), 0);
  const list = rows.filter((b) => b.status === "requested" && vendStatus(b, now).group === "new" || b.status === "paid").slice(0, 8);
  const done = one(sp.done), err = one(sp.err);
  const card = (bg: string, border: string, shadow: string, label: string, value: string | number, color: string, chip: string, icon: React.ReactNode, spk?: boolean) => (
    <div className="c" data-sp={spk ? "1" : undefined} style={{ background: bg, borderColor: border, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, boxShadow: shadow }}>
      <div><div className="m" style={{ color: "var(--ink-700)" }}>{label}</div><div className="s" style={{ color }}>{value}</div></div>
      <span style={{ width: 44, height: 44, minWidth: 44, borderRadius: 12, background: chip, display: "grid", placeItems: "center", color: "var(--surface)" }}>{icon}</span>
    </div>
  );
  const star = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
  const last = rv.data?.[0];
  return (
    <VendorShell active="overview">
      <div className="r" style={{ justifyContent: "space-between" }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Vendor dashboard</h1><span className="t t-ok">Verified</span></div>
      {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Not done</b>{err}</div></div> : null}
      <div className="g" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        {card("linear-gradient(135deg,#F2ECFD,#DCCFF7)", "#C4B1EE", "0 8px 20px rgba(122,79,214,.2)", "New requests", newReq.length, "#6A3FC4", "linear-gradient(135deg,#8B63E0,#6A3FC4)", <svg {...ICO}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.4A8 8 0 1 1 21 12z" /></svg>, true)}
        {card("linear-gradient(135deg,#E9F6EE,#CBEBD8)", "#A9D9BE", "0 8px 20px rgba(31,107,69,.2)", "Upcoming jobs", upcoming.length, "#1F6B45", "linear-gradient(135deg,var(--success-500),var(--success))", <svg {...ICO}><rect x="3" y="4" width="18" height="17" rx="2.5" /><path d="M8 2v4M16 2v4M3 10h18" /></svg>)}
        {card("linear-gradient(135deg,var(--warning-50),var(--warning-100))", "var(--warning-200)", "0 8px 20px rgba(138,91,0,.2)", "Earnings this month", naira(earned), "var(--warning-700)", "linear-gradient(135deg,#C07F0A,var(--warning-700))", <svg {...ICO}><rect x="2" y="6" width="20" height="13" rx="2.5" /><circle cx="12" cy="12.5" r="3" /></svg>)}
        {card("linear-gradient(135deg,#EAF0FF,#CFDCFB)", "#B3C6F2", "0 8px 20px rgba(47,79,163,.2)", "Average rating", rt.data?.review_count ? Number(rt.data.avg_rating).toFixed(1) : "-", "var(--info)", "linear-gradient(135deg,#4C6FD6,var(--info))", <svg {...ICO}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>)}
      </div>
      <div className="c"><h2 className="h2">Booking requests</h2>
        {list.length === 0 ? <div className="state"><h3>No requests right now</h3><p>When customers book you, requests appear here and you get a notification.</p></div> : (
          <table className="tb"><tbody>
            <tr><th>Customer</th><th>Service</th><th>Job details</th><th>Date</th><th>Status</th><th></th></tr>
            {list.map((b) => {
              const st = vendStatus(b, now);
              return (
                <tr key={b.id}>
                  <td data-label="Customer"><Link href={`/vendor/bookings/${b.id}`} style={{ color: "var(--primary)", fontWeight: 700, textDecoration: "underline" }}>{name.get(b.customer_id) ?? "Customer"}</Link></td>
                  <td data-label="Service">{b.service_name}</td><td data-label="Job details">{b.description.length > 48 ? b.description.slice(0, 48) + "…" : b.description}</td><td data-label="Date">{whenUi(b.scheduled_for)}</td>
                  <td data-label="Status">{b.status === "requested" ? "Offer received" : st.label}</td>
                  <td data-label="">
                    {b.status === "requested" ? <><Link className="b p" href={`/vendor/messages?b=${b.id}`} style={bt}>Reply in chat</Link> <Link className="o" href={`/vendor/bookings/${b.id}?decline=1`} style={bt}>Decline</Link></> : null}
                    {b.status === "paid" ? <form action={vComplete} style={{ display: "inline" }}><input type="hidden" name="booking_id" value={b.id} /><input type="hidden" name="back" value="/vendor" /><button className="o" type="submit">Mark complete</button></form> : null}
                  </td>
                </tr>
              );
            })}
          </tbody></table>
        )}
      </div>
      <div className="g" style={{ gridTemplateColumns: "1fr 1fr", alignItems: "start" }}>
        <div className="c"><h2 className="h2">Weekly availability</h2><p className="m" style={{ margin: 0 }}>{hoursText((hrs.data ?? []) as { weekday: number; opens: string | null; closes: string | null }[])} · <Link href="/vendor/availability" style={{ textDecoration: "underline" }}>Edit hours</Link> · <Link href="/vendor/availability" style={{ textDecoration: "underline" }}>Block dates</Link></p></div>
        <div className="c g" style={{ gap: 12, gridColumn: "1/-1" }}>
          <h2 className="h2" style={{ margin: 0 }}>Your work history</h2>
          <p className="m" style={{ margin: 0 }}>Finished jobs recorded on ServiTrust. Only you and ServiTrust admins can see this. Customers do not.</p>
          {histRows.length ? (
            <div style={{ overflowX: "auto" }}><table className="tb"><thead><tr><th scope="col">Work done</th><th scope="col">Date</th><th scope="col">Price</th><th scope="col">Photos</th><th scope="col">Confirmation</th></tr></thead><tbody>
              {histRows.map((h) => {
                const p = (pr ?? []).filter((x) => x.booking_id === h.id);
                const bf = p.some((x) => x.kind === "before"), af = p.some((x) => x.kind === "after");
                return (
                  <tr key={h.id as number}>
                    <td data-label="Work done">{h.service_name as string}</td>
                    <td data-label="Date">{new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Africa/Lagos" }).format(new Date(h.released_at as string))}</td>
                    <td data-label="Price"><b>{naira(h.agreed_price as number)}</b></td>
                    <td data-label="Photos">{p.length ? `${p.length} photo${p.length === 1 ? "" : "s"} (${bf && af ? "before and after" : af ? "after" : "before"})` : "No photos"}</td>
                    <td data-label="Confirmation">{h.released_at && h.confirm_by && new Date(h.released_at as string) < new Date(h.confirm_by as string) ? "Confirmed by customer" : "Confirmed automatically after 24 hours"}</td>
                  </tr>
                );
              })}
            </tbody></table></div>
          ) : <p className="m" style={{ margin: 0 }}>No finished jobs yet. Completed jobs appear here.</p>}
        </div>
        <div className="c"><h2 className="h2">Latest reviews</h2>
          {last ? <p className="m" style={{ margin: 0 }}>{name.get(last.customer_id as string) ?? "Customer"}: {last.comment ? `"${last.comment}"` : star(last.rating as number)} {last.vendor_reply ? null : <Link href="/vendor/reviews" style={{ textDecoration: "underline" }}>Reply to review</Link>}</p> : <p className="m" style={{ margin: 0 }}>No reviews yet.</p>}
        </div>
      </div>
    </VendorShell>
  );
}
