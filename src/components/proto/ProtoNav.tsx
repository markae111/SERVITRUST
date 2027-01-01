/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import { initials } from "@/components/Avatar";
import { getSession, homeFor, type Role } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

type Who = { role: Role; fullName: string } | null;

// The top bar, built from the prototype's markup so spacing and type match exactly.
export async function ProtoNav({ who, unread = 0, photoUrl = null }: { who: Who; unread?: number; photoUrl?: string | null }) {
  if (who && who.role === "customer") {
    if (!photoUrl) {
      const s = await getSession();
      if (s) {
        const supabase = await createClient();
        const { data } = await supabase.from("profiles").select("avatar_path").eq("id", s.id).maybeSingle();
        if (data?.avatar_path) photoUrl = supabase.storage.from("profile-photos").getPublicUrl(data.avatar_path).data.publicUrl;
      }
    }
    const first = who.fullName.split(" ")[0] || "there";
    const ini = initials(who.fullName || "Account");
    const badge = unread > 99 ? "99+" : String(unread);
    const avatar = photoUrl ? <img src={photoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} /> : ini;
    return (
      <div className="n">
        <Link href="/" style={{ display: "block" }}><img className="logo-full" src="/assets/cf43e46e1c0597ed3ae7643275f332d5.png" alt="ServiTrust: Trusted Services. Better Living." style={{ height: "52px", width: "auto", display: "block" }} /><img className="logo-mark" src="/assets/51c80a8944836e6c19c9feb4f60abab5.png" alt="ServiTrust" style={{ display: "none", height: "44px", width: "auto" }} /></Link>
        <input type="checkbox" id="mnav" className="nav-chk" aria-label="Toggle menu" /><label htmlFor="mnav" className="nav-btn" aria-hidden="true"><span></span><span></span><span></span></label>
        <div className="r hdr-links"><Link href="/vendors">Find services</Link><Link href="/customer">My dashboard</Link><Link className="hdr-mob" href="/customer/notifications">Notifications{unread > 0 ? <span className="nb" aria-label={`${unread} unread`}>{badge}</span> : null}</Link></div>
        <div className="r hdr-user">
          <div className="hdr-quick"><Link className="qi qi-notifications" href="/customer/notifications" aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"} title="Notifications"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"></path><path d="M10.3 21a2 2 0 0 0 3.4 0"></path></svg>{unread > 0 ? <span className="qb" aria-hidden="true">{badge}</span> : null}</Link></div>
          <form action={signOut} className="hdr-mobonly hdr-logout"><button type="submit" className="hdr-out"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><path d="M16 17l5-5-5-5"></path><path d="M21 12H9"></path></svg>Log out</button></form>
          <div className="hdr-me" tabIndex={0} role="group" aria-label="Account menu"><span className="hdr-me-btn" aria-hidden="true"><span className="hdr-av">{avatar}</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"></path></svg></span>
            <div className="hdr-menu"><div className="hdr-menu-hd"><span className="hdr-av">{avatar}</span><div><b>{who.fullName || "Your account"}</b><span>Customer account</span></div></div>
              <Link href="/customer"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"></path></svg>My dashboard</Link>
              <form action={signOut}><button type="submit" className="hdr-menu-out"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"></path></svg>Log out</button></form>
            </div>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="n"><Link href="/" style={{ display: "block" }}><img className="logo-full" src="/assets/cf43e46e1c0597ed3ae7643275f332d5.png" alt="ServiTrust: Trusted Services. Better Living." style={{ height: "52px", width: "auto", display: "block" }} /><img className="logo-mark" src="/assets/51c80a8944836e6c19c9feb4f60abab5.png" alt="ServiTrust" style={{ display: "none", height: "44px", width: "auto" }} /></Link><input type="checkbox" id="mnav" className="nav-chk" aria-label="Toggle menu" /><label htmlFor="mnav" className="nav-btn" aria-hidden="true"><span></span><span></span><span></span></label><div className="r" style={{ gap: "28px", fontSize: "14px", fontWeight: "600", display: who ? "none" : undefined }}><Link href="/">Home</Link><Link href="/vendors">Find services</Link><Link href="/about">About Us</Link><Link href="/faq">FAQs</Link></div>
    {who ? <div className="r hdr-user">
      <Link className="hdr-mobonly" href={homeFor(who.role)}>My dashboard</Link>
      <form action={signOut} className="hdr-mobonly hdr-logout"><button type="submit" className="hdr-out"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><path d="M16 17l5-5-5-5"></path><path d="M21 12H9"></path></svg>Log out</button></form>
      <div className="hdr-me" tabIndex={0} role="group" aria-label="Account menu"><span className="hdr-me-btn" aria-hidden="true"><span className="hdr-av">{initials(who.fullName || "Account")}</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"></path></svg></span>
        <div className="hdr-menu"><div className="hdr-menu-hd"><span className="hdr-av">{initials(who.fullName || "Account")}</span><div><b>{who.fullName || "Your account"}</b><span>{who.role === "vendor" ? "Vendor account" : "Admin account"}</span></div></div>
          <Link href={homeFor(who.role)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"></path></svg>My dashboard</Link>
          <form action={signOut}><button type="submit" className="hdr-menu-out"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"></path></svg>Log out</button></form>
        </div>
      </div>
    </div> : (
      <div className="r"><Link className="o" href="/login" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Login</Link><Link className="b p" href="/signup" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Sign Up</Link></div>
    )}
    </div>
  );
}
