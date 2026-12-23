import Link from "next/link";
import { CustomerShell, CUST_FIRST } from "@/components/cust/CustomerShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";
import { ago, custLink, notifKind, uiStatus, totalUi, whenUi , nowMs } from "@/lib/customer";
import { naira } from "@/lib/format";

export const metadata = { title: "Overview · ServiTrust" };

const ICO = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export default async function CustomerOverview() {
  const s = await requireRole("customer");
  const supabase = await createClient();
  const [bk, nt, um, rv, vn] = await Promise.all([
    supabase.from("bookings").select(BOOKING_COLS).eq("customer_id", s.id).order("scheduled_for", { ascending: true }).limit(200),
    supabase.from("notifications").select("id, title, body, link, created_at").eq("user_id", s.id).order("created_at", { ascending: false }).limit(3),
    supabase.rpc("my_unread_by_booking"),
    supabase.from("reviews").select("booking_id").eq("customer_id", s.id),
    supabase.from("vendors").select("id, business_name"),
  ]);
  const rows = (bk.data ?? []) as Booking[];
  const vname = new Map((vn.data ?? []).map((v) => [v.id as string, v.business_name as string]));
  const reviewed = new Set((rv.data ?? []).map((r) => r.booking_id as number));
  const now = nowMs();
  const upcoming = rows.filter((b) => uiStatus(b, now).upcoming);
  const done = rows.filter((b) => b.status === "released");
  const year = new Date().getFullYear();
  const spent = rows.filter((b) => ["paid", "complete", "released"].includes(b.status) && new Date(b.created_at).getFullYear() === year).reduce((a, b) => a + totalUi(b), 0);
  const unread = ((um.data ?? []) as { n: number }[]).reduce((a, r) => a + Number(r.n), 0);
  const toReview = [...done].reverse().find((b) => !reviewed.has(b.id));
  const card = (bg: string, border: string, shadow: string, label: string, value: string | number, color: string, chip: string, icon: React.ReactNode, sp?: boolean) => (
    <div className="c" data-sp={sp ? "1" : undefined} style={{ background: bg, borderColor: border, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, boxShadow: shadow }}>
      <div><div className="m" style={{ color: "var(--ink-700)" }}>{label}</div><div className="s" style={{ color }}>{value}</div></div>
      <span style={{ width: 44, height: 44, minWidth: 44, borderRadius: 12, background: chip, display: "grid", placeItems: "center", color: "var(--surface)" }}>{icon}</span>
    </div>
  );
  return (
    <CustomerShell active="overview">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Welcome back, {CUST_FIRST(s.fullName)} 👋</h1>
      <div className="g" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
        {card("linear-gradient(135deg,#F2ECFD,#DCCFF7)", "#C4B1EE", "0 8px 20px rgba(122,79,214,.2)", "Upcoming bookings", upcoming.length, "#6A3FC4", "linear-gradient(135deg,#8B63E0,#6A3FC4)", <svg {...ICO}><rect x="3" y="4" width="18" height="17" rx="2.5" /><path d="M8 2v4M16 2v4M3 10h18" /></svg>, true)}
        {card("linear-gradient(135deg,#E9F6EE,#CBEBD8)", "#A9D9BE", "0 8px 20px rgba(31,107,69,.2)", "Completed jobs", done.length, "#1F6B45", "linear-gradient(135deg,var(--success-500),var(--success))", <svg {...ICO}><path d="M4 12l5 5L20 6" /></svg>)}
        {card("linear-gradient(135deg,var(--warning-50),var(--warning-100))", "var(--warning-200)", "0 8px 20px rgba(138,91,0,.2)", "Spent this year", naira(spent), "var(--warning-700)", "linear-gradient(135deg,#C07F0A,var(--warning-700))", <svg {...ICO}><rect x="2" y="6" width="20" height="13" rx="2.5" /><path d="M2 10h20" /></svg>)}
        {card("linear-gradient(135deg,#EAF0FF,#CFDCFB)", "#B3C6F2", "0 8px 20px rgba(47,79,163,.2)", "Unread messages", unread, "var(--info)", "linear-gradient(135deg,#4C6FD6,var(--info))", <svg {...ICO}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.4A8 8 0 1 1 21 12z" /></svg>)}
      </div>
      <div className="c">
        <h2 className="h2">Upcoming bookings</h2>
        {upcoming.length === 0 ? (
          <div className="state"><h3>No upcoming bookings</h3><p>When you book a vendor, your requests and payments show up here.</p><Link className="b" href="/vendors">Find services</Link></div>
        ) : (
          <table className="tb"><tbody>
            <tr><th>Vendor</th><th>Service</th><th>Date</th><th>Status</th><th></th></tr>
            {upcoming.slice(0, 6).map((b) => {
              const st = uiStatus(b, now);
              return (
                <tr key={b.id}>
                  <td data-label="Vendor">{vname.get(b.vendor_id) ?? "Vendor"}</td><td data-label="Service">{b.service_name}</td><td data-label="Date">{whenUi(b.scheduled_for)}</td><td data-label="Status">{st.label}</td>
                  <td data-label="">
                    {st.key === "awaiting" ? <Link className="b" href={`/customer/bookings/${b.id}/pay`} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Pay now</Link> : null}
                    {st.key === "confirm" ? <Link className="b p" href={`/customer/bookings/${b.id}/confirm`} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Confirm job</Link> : null}
                    {["awaiting", "negreq", "negquote"].includes(st.key) ? <> <Link className="o" href={`/customer/bookings?b=${b.id}&cancel=1`} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Cancel</Link></> : null}
                  </td>
                </tr>
              );
            })}
          </tbody></table>
        )}
      </div>
      {toReview ? (
        <div className="c"><h2 className="h2">Recently completed</h2>
          <div className="r" style={{ justifyContent: "space-between" }}>
            <span>{vname.get(toReview.vendor_id) ?? "Vendor"} · {toReview.service_name} · {whenUi(toReview.scheduled_for).split(",")[0]}</span>
            <Link className="b p" href={`/customer/reviews?b=${toReview.id}`} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Leave a review</Link>
          </div>
        </div>
      ) : null}
      <div className="c g" style={{ gap: 10 }}>
        <div className="r" style={{ justifyContent: "space-between" }}><h2 className="h2" style={{ margin: 0 }}>Recent activity</h2><Link href="/customer/notifications" style={{ textDecoration: "underline", fontSize: 14 }}>View all notifications</Link></div>
        {(nt.data ?? []).length === 0 ? <p className="m" style={{ margin: 0 }}>Nothing yet. Updates about your bookings will show here.</p> : null}
        {(nt.data ?? []).map((n) => {
          const k = notifKind(n as { title: string; body: string | null; link: string | null });
          return <div key={n.id} className="r" style={{ gap: 10 }}><span className={`t ${k.cls}`}>{k.kind}</span><Link href={custLink(n.link as string | null)} style={{ color: "inherit" }}>{n.title}</Link><span className="m" style={{ fontSize: 13 }}>{ago(n.created_at as string)}</span></div>;
        })}
      </div>
    </CustomerShell>
  );
}
