import { Logo } from "@/components/Logo";
import { SideNav, type NavItem } from "@/components/SideNav";
import { signOut } from "@/app/auth/actions";
import { Avatar } from "@/components/Avatar";

export function AppShell({
  title,
  name,
  items,
  photoUrl,
  children,
}: {
  title: string;
  name: string;
  items: NavItem[];
  photoUrl?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="st-app">
      <aside className="st-side">
        <div style={{ padding: "4px 8px 8px" }}>
          <Logo />
          <p className="st-muted" style={{ marginTop: 4 }}>{title}</p>
        </div>
        <div className="st-who" style={{ gridAutoFlow: "column", justifyContent: "start", alignItems: "center", gap: 10 }}>
          <Avatar url={photoUrl} name={name || "Account"} size={40} />
          <b>{name || "Your account"}</b>
        </div>
        <SideNav items={items} />
        <hr />
        <form action={signOut}>
          <button type="submit" className="st-nav">Log out</button>
        </form>
      </aside>
      <main className="st-main">{children}</main>
    </div>
  );
}
