import Link from "next/link";
import { cloneElement, type ReactElement } from "react";
import { SB_COLOR } from "@/lib/sbColors";
import "../../app/prototype.css";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import { initials } from "@/components/Avatar";

const ICON = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, className: "sb-ic" } as const;
const ITEMS: { key: string; href: string; label: string; icon: React.ReactNode }[] = [
  { key: "overview", href: "/customer", label: "Overview", icon: <svg {...ICON}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg> },
  { key: "find", href: "/vendors", label: "Find services", icon: <svg {...ICON}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" /></svg> },
  { key: "bookings", href: "/customer/bookings", label: "My bookings", icon: <svg {...ICON}><rect x="3" y="4" width="18" height="17" rx="2.5" /><path d="M8 2v4M16 2v4M3 10h18" /></svg> },
  { key: "messages", href: "/customer/messages", label: "Messages", icon: <svg {...ICON}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.4A8 8 0 1 1 21 12z" /></svg> },
  { key: "notifications", href: "/customer/notifications", label: "Notifications", icon: <svg {...ICON}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a2 2 0 0 0 3.4 0" /></svg> },
  { key: "reviews", href: "/customer/reviews", label: "Reviews", icon: <svg {...ICON}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg> },
  { key: "profile", href: "/customer/profile", label: "Profile and settings", icon: <svg {...ICON}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg> },
];

export type CustKey = "overview" | "bookings" | "messages" | "notifications" | "reviews" | "profile";

// The signed-in customer layout from the UI: the sidebar and the page area.
export async function CustomerShell({ active, children }: { active?: CustKey; children: React.ReactNode }) {
  const s = await requireRole("customer");
  const supabase = await createClient();
  const [un, um, ph] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", s.id).eq("read", false),
    supabase.rpc("my_unread_by_booking"),
    supabase.from("profiles").select("avatar_path").eq("id", s.id).maybeSingle(),
  ]);
  const notif = un.count ?? 0;
  const msgs = ((um.data ?? []) as { n: number }[]).reduce((a, r) => a + Number(r.n), 0);
  const avatar = ph.data?.avatar_path ? supabase.storage.from("profile-photos").getPublicUrl(ph.data.avatar_path).data.publicUrl : null;
  const counts: Record<string, number> = { messages: msgs, notifications: notif };
  return (
    <div className="dc">
      <div className="d">
        <div className="sb">
          <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px 16px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/51c80a8944836e6c19c9feb4f60abab5.png" alt="" style={{ height: 38, width: "auto" }} /><b className="sb-name" style={{ color: "var(--surface)", fontSize: 18, lineHeight: 1.2 }}>ServiTrust</b>
          </Link>
          <input type="checkbox" id="mnav" className="nav-chk" aria-label="Toggle menu" />
          <label htmlFor="mnav" className="nav-btn" aria-hidden="true"><span></span><span></span><span></span></label>
          <div className="sb-profile" style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", marginBottom: 8, borderRadius: 8, background: "rgba(255,255,255,.1)" }}>
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="Profile photo" style={{ width: 40, height: 40, minWidth: 40, borderRadius: 20, objectFit: "cover" }} />
            ) : (
              <span style={{ width: 40, height: 40, minWidth: 40, borderRadius: 20, background: "linear-gradient(135deg,var(--sand-100),var(--sand-200))", color: "var(--ink-700)", display: "grid", placeItems: "center", fontWeight: 700 }} role="img" aria-label="Profile photo">{initials(s.fullName || "Me")}</span>
            )}
            <span style={{ color: "var(--surface)", fontSize: 14, fontWeight: 600 }}>{s.fullName || "Your account"}</span>
          </div>
          {ITEMS.map((i) => (
            <Link key={i.key} href={i.href} className={active === i.key ? "on" : undefined} aria-current={active === i.key ? "page" : undefined}>
              {cloneElement(i.icon as ReactElement<{ style?: React.CSSProperties }>, { style: SB_COLOR[i.key] ? { color: SB_COLOR[i.key], opacity: 1 } : undefined })}<span className="sb-lab">{i.label}</span>
              {counts[i.key] ? <span className="nb" aria-label={`${counts[i.key]} unread`}>{counts[i.key]}</span> : null}
            </Link>
          ))}
          <form action={signOut}>
            <button type="submit" className="sb-out">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><path d="M16 17l5-5-5-5"></path><path d="M21 12H9"></path></svg>Log out
            </button>
          </form>
        </div>
        <div style={{ flex: 1, padding: "32px 40px" }} className="g">{children}</div>
      </div>
    </div>
  );
}

export const CUST_FIRST = (name: string) => name.trim().split(/\s+/)[0] || "there";
