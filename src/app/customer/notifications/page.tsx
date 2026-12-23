import Link from "next/link";
import { CustomerShell } from "@/components/cust/CustomerShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { markNotificationsRead } from "@/app/bookings/jobActions";
import { ago, custLink, notifKind } from "@/lib/customer";
import { openNotification } from "../actions";

export const metadata = { title: "Notifications · ServiTrust" };

export default async function CustomerNotifications(props: PageProps<"/customer/notifications">) {
  const sp = await props.searchParams;
  const s = await requireRole("customer");
  const supabase = await createClient();
  const { data, error } = await supabase.from("notifications").select("id, title, body, link, read, created_at").eq("user_id", s.id).order("created_at", { ascending: false }).limit(50);
  const all = data ?? [];
  const unread = all.filter((n) => !n.read);
  const onlyUnread = (Array.isArray(sp.tab) ? sp.tab[0] : sp.tab) === "unread";
  const rows = onlyUnread ? unread : all;
  return (
    <CustomerShell active="notifications">
      <div style={{ flex: 1, padding: "32px 40px" }} className="g">
        <div className="r" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Notifications</h1>
          <form action={markNotificationsRead}><button className="o" type="submit">Mark all as read</button></form>
        </div>
        <div className="r" role="tablist" aria-label="Filter notifications" style={{ gap: 10, flexWrap: "wrap" }}>
          <Link className="tab" role="tab" aria-selected={!onlyUnread} href="/customer/notifications">All</Link>
          <Link className="tab" role="tab" aria-selected={onlyUnread} href="/customer/notifications?tab=unread">Unread<span className="nb" style={{ background: "var(--surface)", color: "var(--primary)" }}>{unread.length}</span></Link>
        </div>
        {error ? <div className="banner err" role="alert"><div><b>Could not load notifications</b>Check your internet connection and refresh the page.</div></div> : null}
        <div className="g" style={{ gap: 12 }}>
          {rows.map((n) => {
            const k = notifKind(n);
            const to = custLink(n.link);
            return (
              <div key={n.id} className="r" style={{ padding: "16px 20px", border: "1px solid var(--line-strong)", borderRadius: 12, alignItems: "flex-start", gap: 14, flexWrap: "wrap", background: n.read ? "var(--surface)" : "var(--primary-50)" }}>
                <div style={{ flex: 1, minWidth: 240 }}>
                  <div className="r" style={{ gap: 8, flexWrap: "wrap" }}><span className={`t ${k.cls}`}>{k.kind}</span><b>{n.title}</b>{n.read ? null : <span className="t t-info">New</span>}</div>
                  {n.body ? <p className="m" style={{ margin: "6px 0 2px" }}>{n.body}</p> : null}
                  <span className="m" style={{ fontSize: 13 }}>{ago(n.created_at)}</span>
                </div>
                <form action={openNotification}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="to" value={to} /><button className="o" type="submit" style={{ minHeight: 40 }}>{k.cta}</button></form>
              </div>
            );
          })}
          {!rows.length && !error ? (
            <div className="state" style={{ margin: 20 }}><span className="ico" /><h3>You are all caught up</h3><p>New booking updates, messages and payment alerts will show up here.</p>{onlyUnread ? <Link className="o" href="/customer/notifications">Show all notifications</Link> : null}</div>
          ) : null}
        </div>
        <p className="m" style={{ margin: 0, fontSize: 13 }}>Notifications are kept for 60 days. Email alerts can be changed in <Link href="/customer/profile" style={{ textDecoration: "underline" }}>Profile and settings</Link>.</p>
      </div>
    </CustomerShell>
  );
}
