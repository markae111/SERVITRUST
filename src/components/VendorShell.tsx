import Link from "next/link";
import { cloneElement, type ReactElement } from "react";
import { SB_COLOR } from "@/lib/sbColors";
import "../app/prototype.css";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/actions";
import { initials, vendorPhotoUrl } from "@/components/Avatar";
import { AccountBar } from "@/components/AccountBar";

const ICON = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, className: "sb-ic" } as const;
const ITEMS: { key: string; href: string; label: string; icon: React.ReactNode }[] = [
  { key: "overview", href: "/vendor", label: "Overview", icon: <svg {...ICON}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg> },
  { key: "bookings", href: "/vendor/bookings", label: "Bookings", icon: <svg {...ICON}><rect x="3" y="4" width="18" height="17" rx="2.5" /><path d="M8 2v4M16 2v4M3 10h18" /></svg> },
  { key: "services", href: "/vendor/services", label: "My services", icon: <svg {...ICON}><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" /></svg> },
  { key: "availability", href: "/vendor/availability", label: "Availability", icon: <svg {...ICON}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg> },
  { key: "earnings", href: "/vendor/earnings", label: "Earnings", icon: <svg {...ICON}><rect x="2" y="6" width="20" height="13" rx="2.5" /><circle cx="12" cy="12.5" r="3" /></svg> },
  { key: "reviews", href: "/vendor/reviews", label: "Reviews", icon: <svg {...ICON}><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg> },
  { key: "messages", href: "/vendor/messages", label: "Messages", icon: <svg {...ICON}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.4A8 8 0 1 1 21 12z" /></svg> },
  { key: "notifications", href: "/vendor/notifications", label: "Notifications", icon: <svg {...ICON}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a2 2 0 0 0 3.4 0" /></svg> },
  { key: "profile", href: "/vendor/profile", label: "Profile and verification", icon: <svg {...ICON}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg> },
];

export type VendKey = "overview" | "bookings" | "services" | "availability" | "earnings" | "reviews" | "messages" | "notifications" | "profile";

// The signed-in vendor layout from the UI: the sidebar and the page area. Until an admin approves the vendor,
// every item except Overview and Profile leads to the "opens after approval" page.
export async function VendorShell({ active, children }: { active?: VendKey; children: React.ReactNode }) {
  const s = await requireRole("vendor");
  const supabase = await createClient();
  // Everything the sidebar needs is fetched together, so it costs one trip to the database, not three.
  const [vs, ph, un, um, nw] = await Promise.all([
    getVendorState(),
    supabase.from("vendors").select("photo_path").eq("id", s.id).maybeSingle(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", s.id).eq("read", false),
    supabase.rpc("my_unread_by_booking"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("vendor_id", s.id).eq("status", "requested").gt("respond_by", new Date().toISOString()),
  ]);
  const live = vendorIsLive(vs);
  const photo = await vendorPhotoUrl(ph.data?.photo_path);
  const msgs = live ? ((um.data ?? []) as { n: number }[]).reduce((a, r) => a + Number(r.n), 0) : 0;
  const counts: Record<string, number> = { bookings: live ? (nw.count ?? 0) : 0, messages: msgs, notifications: un.count ?? 0 };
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
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="Profile photo" style={{ width: 40, height: 40, minWidth: 40, borderRadius: 20, objectFit: "cover" }} />
            ) : (
              <span style={{ width: 40, height: 40, minWidth: 40, borderRadius: 20, background: "linear-gradient(135deg,var(--sand-100),var(--sand-200))", color: "var(--ink-700)", display: "grid", placeItems: "center", fontWeight: 700 }} role="img" aria-label="Profile photo">{initials(s.fullName || "Me")}</span>
            )}
            <span style={{ color: "var(--surface)", fontSize: 14, fontWeight: 600 }}>{s.fullName || "Your account"}</span>
          </div>
          {ITEMS.map((i) => {
            const locked = !live && !["overview", "profile", "services", "availability"].includes(i.key);
            return (
              <Link key={i.key} href={locked ? `/vendor/locked?p=${i.label.split(" ")[0]}` : i.href} className={active === i.key ? "on" : undefined} aria-current={active === i.key ? "page" : undefined}>
                {cloneElement(i.icon as ReactElement<{ style?: React.CSSProperties }>, { style: SB_COLOR[i.key] ? { color: SB_COLOR[i.key], opacity: 1 } : undefined })}<span className="sb-lab">{i.label}</span>
                {counts[i.key] && !locked ? <span className="nb" aria-label={`${counts[i.key]} unread`}>{counts[i.key]}</span> : null}
              </Link>
            );
          })}
          <form action={signOut}>
            <button type="submit" className="sb-out">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><path d="M16 17l5-5-5-5"></path><path d="M21 12H9"></path></svg>Log out
            </button>
          </form>
        </div>
        <div className="pw" style={{ flex: 1, minWidth: 0 }}>
          <AccountBar name={s.fullName} roleLabel="Vendor account" profileHref="/vendor/profile" profileLabel="Profile and verification" photo={photo} />
          <div style={{ padding: "32px 40px" }} className="g">{children}</div>
        </div>
      </div>
    </div>
  );
}
