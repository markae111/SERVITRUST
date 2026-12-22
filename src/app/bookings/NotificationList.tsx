import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { when } from "@/lib/bookings";
import { markNotificationsRead } from "./jobActions";

type N = { id: string; title: string; body: string | null; link: string | null; read: boolean; created_at: string };

// Notification links are saved as /bookings/1050. Each role has its own booking address.
const linkFor = (link: string | null, role: "customer" | "vendor") => {
  if (!link) return null;
  const m = /^\/bookings\/(\d+)$/.exec(link);
  if (m) return `/${role}/bookings/${m[1]}`;
  if (link.startsWith("/vendor/") && role === "vendor") return link;
  return null;
};

export async function NotificationList({ userId, role }: { userId: string; role: "customer" | "vendor" }) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("notifications").select("id, title, body, link, read, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(50);
  const rows = (data ?? []) as N[];
  const unread = rows.filter((n) => !n.read).length;
  return (
    <>
      {error ? <div className="st-banner err" role="alert"><b>Could not load notifications</b>Check your internet connection and refresh the page.</div> : null}
      {unread > 0 ? (
        <form action={markNotificationsRead}><button type="submit" className="st-btn st-outline">Mark all {unread} as read</button></form>
      ) : null}
      {rows.length === 0 && !error ? <div className="st-banner info" role="status"><b>Nothing yet</b>Updates about your bookings will appear here.</div> : null}
      <div className="st-stack">
        {rows.map((n) => {
          const href = linkFor(n.link, role);
          const inner = (
            <>
              <div className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
                <b>{n.title}</b>
                {n.read ? null : <span className="st-tag info">New</span>}
              </div>
              {n.body ? <p>{n.body}</p> : null}
              <span className="st-muted">{when(n.created_at)}</span>
            </>
          );
          return href ? (
            <Link key={n.id} href={href} className="st-card st-stack" style={{ gap: 4, textDecoration: "none", color: "inherit" }}>{inner}</Link>
          ) : (
            <div key={n.id} className="st-card st-stack" style={{ gap: 4 }}>{inner}</div>
          );
        })}
      </div>
    </>
  );
}
