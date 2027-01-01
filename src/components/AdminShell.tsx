import Link from "next/link";
import { cloneElement, type ReactElement } from "react";
import { SB_COLOR } from "@/lib/sbColors";
import "../app/prototype.css";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { AccountBar } from "@/components/AccountBar";
import { signOut } from "@/app/auth/actions";
import { initials } from "@/components/Avatar";
import { canDo, getAdminRole, ROLE_LABEL, type Perm } from "@/lib/admin";

const ICON = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, className: "sb-ic" } as const;
export type AdminKey = "overview" | "customers" | "vendors" | "verification" | "bookings" | "disputes" | "categories" | "roles" | "audit" | "settings";
const ITEMS: { key: AdminKey; href: string; label: string; perm?: Perm; icon: React.ReactNode }[] = [
  { key: "overview", href: "/admin", label: "Overview", icon: <svg {...ICON}><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></svg> },
  { key: "customers", href: "/admin/users", label: "Customers", icon: <svg {...ICON}><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0" /><path d="M17 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6" /></svg> },
  { key: "vendors", href: "/admin/vendors", label: "Vendors", icon: <svg {...ICON}><path d="M3 9l2-5h14l2 5M3 9v11h18V9M3 9h18M9 20v-6h6v6" /></svg> },
  { key: "verification", href: "/admin/verification", label: "Verification queue", icon: <svg {...ICON}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg> },
  { key: "bookings", href: "/admin/bookings", label: "Bookings", icon: <svg {...ICON}><rect x="3" y="4" width="18" height="17" rx="2.5" /><path d="M8 2v4M16 2v4M3 10h18" /></svg> },
  { key: "disputes", href: "/admin/disputes", label: "Reports and disputes", icon: <svg {...ICON}><path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18h.01" /></svg> },
  { key: "categories", href: "/admin/categories", label: "Categories", perm: "categories", icon: <svg {...ICON}><path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" /></svg> },
  { key: "roles", href: "/admin/roles", label: "Roles and permissions", perm: "roles", icon: <svg {...ICON}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg> },
  { key: "audit", href: "/admin/audit", label: "Audit log", perm: "audit", icon: <svg {...ICON}><path d="M6 3h9l4 4v14H6z" /><path d="M9 12h7M9 16h7" /></svg> },
  { key: "settings", href: "/admin/settings", label: "Settings", perm: "settings", icon: <svg {...ICON}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg> },
];

// The signed-in admin layout from the UI. Only the pages the admin's role may open are listed.
export async function AdminShell({ active, children }: { active?: AdminKey; children: React.ReactNode }) {
  const s = await requireRole("admin");
  const supabase = await createClient();
  const head = { count: "exact" as const, head: true };
  const [role, ver, dsp] = await Promise.all([
    getAdminRole(),
    supabase.from("vendors").select("id", head).eq("status", "pending").not("submitted_at", "is", null),
    supabase.from("disputes").select("id", head).is("resolved_at", null),
  ]);
  const counts: Record<string, number> = { verification: ver.count ?? 0, disputes: dsp.count ?? 0 };
  return (
    <div className="dc">
      <div className="d">
        <div className="sb">
          <Link href="/admin" style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px 16px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/51c80a8944836e6c19c9feb4f60abab5.png" alt="" style={{ height: 38, width: "auto" }} /><b className="sb-name" style={{ color: "var(--surface)", fontSize: 18, lineHeight: 1.2 }}>ServiTrust Admin</b>
          </Link>
          <input type="checkbox" id="mnav" className="nav-chk" aria-label="Toggle menu" />
          <label htmlFor="mnav" className="nav-btn" aria-hidden="true"><span></span><span></span><span></span></label>
          <div className="sb-profile" style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", marginBottom: 8, borderRadius: 8, background: "rgba(255,255,255,.1)" }}>
            <span style={{ width: 40, height: 40, minWidth: 40, borderRadius: 20, background: "linear-gradient(135deg,var(--sand-100),var(--sand-200))", color: "var(--ink-700)", display: "grid", placeItems: "center", fontWeight: 700 }} role="img" aria-label="Profile photo">{initials(s.fullName || "Admin")}</span>
            <span style={{ color: "var(--surface)", fontSize: 14, fontWeight: 600 }}>{role === "super_admin" ? "Super admin" : s.fullName || ROLE_LABEL[role]}</span>
          </div>
          {ITEMS.filter((i) => !i.perm || canDo(role, i.perm)).map((i) => (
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
        <div className="pw" style={{ flex: 1, minWidth: 0 }}>
          <AccountBar name={role === "super_admin" ? "Super admin" : s.fullName || ROLE_LABEL[role]} roleLabel="Admin account" profileHref="/admin" profileLabel="Admin overview" />
          <div style={{ padding: "32px 40px" }} className="g">{children}</div>
        </div>
      </div>
    </div>
  );
}
