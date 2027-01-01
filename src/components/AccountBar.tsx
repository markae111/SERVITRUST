import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import { initials } from "@/components/Avatar";

// The slim top bar on desktop vendor and admin pages: the account menu with Log out.
// On a phone this bar is hidden and Log out sits inside the hamburger menu instead.
export function AccountBar({ name, roleLabel, profileHref, profileLabel, photo }: { name: string; roleLabel: string; profileHref: string; profileLabel: string; photo?: string | null }) {
  const av = photo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} />
    : initials(name || "Account");
  const first = (name || "Account").split(" ")[0];
  return (
    <div className="acct-bar">
      <div className="hdr-me" tabIndex={0} role="group" aria-label="Account menu">
        <span className="hdr-me-btn" aria-hidden="true">
          <span className="hdr-av">{av}</span><b className="acct-first">{first}</b>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
        </span>
        <div className="hdr-menu">
          <div className="hdr-menu-hd"><span className="hdr-av">{av}</span><div><b>{name || "Your account"}</b><span>{roleLabel}</span></div></div>
          <Link href={profileHref}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" /></svg>{profileLabel}
          </Link>
          <form action={signOut}>
            <button type="submit" className="hdr-menu-out">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>Log out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
