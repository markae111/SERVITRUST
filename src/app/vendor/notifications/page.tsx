import Link from "next/link";
import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { markNotificationsRead } from "@/app/bookings/jobActions";
import { ago } from "@/lib/customer";
import { openVendorNotification } from "../jobs";

export const metadata = { title: "Notifications · ServiTrust" };

// A short tag and wording for a notification, worked out from its text.
function kindOf(n: { title: string; body: string | null }) {
  const t = `${n.title} ${n.body ?? ""}`.toLowerCase();
  if (/payout|payment|paid|refund|released|earn/.test(t)) return { kind: "Payment", cls: "t-ok", cta: "View earnings", to: "/vendor/earnings" };
  if (/review/.test(t)) return { kind: "Review", cls: "t-info", cta: "View reviews", to: "/vendor/reviews" };
  if (/message|replied|chat/.test(t)) return { kind: "Message", cls: "t-info", cta: "Open messages", to: "/vendor/messages" };
  if (/new request|offer|counter|answer|reply|expire|cancel|problem|claim|dispute|confirm/.test(t)) return { kind: "Action needed", cls: "t-warn", cta: "Open", to: "/vendor/bookings" };
  if (/approved|rejected|verification|document|profile|bank/.test(t)) return { kind: "Account", cls: "t-info", cta: "Open profile", to: "/vendor/profile" };
  return { kind: "Booking", cls: "t-info", cta: "View booking", to: "/vendor/bookings" };
}
function target(link: string | null, fallback: string) {
  const m = link ? /^\/bookings\/(\d+)/.exec(link) : null;
  if (m) return `/vendor/bookings/${m[1]}`;
  return link && link.startsWith("/vendor") ? link : fallback;
}

export default async function VendorNotifications(props: PageProps<"/vendor/notifications">) {
  const sp = await props.searchParams;
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked?p=Notifications");
  const supabase = await createClient();
  const { data, error } = await supabase.from("notifications").select("id, title, body, link, read, created_at").eq("user_id", s.id).order("created_at", { ascending: false }).limit(50);
  const all = data ?? [];
  const unread = all.filter((n) => !n.read);
  const only = (Array.isArray(sp.tab) ? sp.tab[0] : sp.tab) === "unread";
  const rows = only ? unread : all;
  return (
    <VendorShell active="notifications">
      <div className="r" style={{ justifyContent: "space-between", flexWrap: "wrap" }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Notifications</h1><form action={markNotificationsRead}><button className="o" type="submit">Mark all as read</button></form></div>
      <div className="r" role="tablist" aria-label="Filter notifications" style={{ gap: 10, flexWrap: "wrap" }}>
        <Link className="tab" role="tab" aria-selected={!only} href="/vendor/notifications">All</Link>
        <Link className="tab" role="tab" aria-selected={only} href="/vendor/notifications?tab=unread">Unread<span className="nb" style={{ background: "var(--surface)", color: "var(--primary)" }}>{unread.length}</span></Link>
      </div>
      {error ? <div className="banner err" role="alert"><div><b>Could not load notifications</b>Check your internet connection and refresh the page.</div></div> : null}
      <div className="g" style={{ gap: 12 }}>
        {rows.map((n) => {
          const k = kindOf(n);
          return (
            <div key={n.id as string} className="r" style={{ padding: "16px 20px", border: "1px solid var(--line-strong)", borderRadius: 12, alignItems: "flex-start", gap: 14, flexWrap: "wrap", background: n.read ? "var(--surface)" : "var(--primary-50)" }}>
              <div style={{ flex: 1, minWidth: 240 }}>
                <div className="r" style={{ gap: 8, flexWrap: "wrap" }}><span className={`t ${k.cls}`}>{k.kind}</span><b>{n.title as string}</b>{n.read ? null : <span className="t t-info">New</span>}</div>
                {n.body ? <p className="m" style={{ margin: "6px 0 2px" }}>{n.body as string}</p> : null}
                <span className="m" style={{ fontSize: 13 }}>{ago(n.created_at as string)}</span>
              </div>
              <form action={openVendorNotification}><input type="hidden" name="id" value={n.id as string} /><input type="hidden" name="to" value={target(n.link as string | null, k.to)} /><button className="o" type="submit" style={{ minHeight: 40 }}>{k.cta}</button></form>
            </div>
          );
        })}
        {!rows.length && !error ? <div className="state" style={{ margin: 20 }}><span className="ico" /><h3>You are all caught up</h3><p>New booking updates, messages and payment alerts will show up here.</p>{only ? <Link className="o" href="/vendor/notifications">Show all notifications</Link> : null}</div> : null}
      </div>
      <p className="m" style={{ margin: 0, fontSize: 13 }}>Notifications are kept for 60 days. Email alerts can be changed in <Link href="/vendor/profile" style={{ textDecoration: "underline" }}>Profile and verification</Link>.</p>
    </VendorShell>
  );
}
