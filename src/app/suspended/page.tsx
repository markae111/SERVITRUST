import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { SubmitButton } from "@/components/SubmitButton";
import { signOut } from "@/app/auth/actions";
import { getSession, homeFor } from "@/lib/session";

export const metadata = { title: "Account suspended · ServiTrust" };

export default async function SuspendedPage() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.suspended) redirect(homeFor(s.role));
  return (
    <>
      <header className="st-top"><Logo /></header>
      <main className="st-page st-narrow">
        <div className="st-card">
          <span className="st-tag no">Suspended</span>
          <h1 className="st-title">Your account is suspended</h1>
          <p className="st-muted">You cannot make bookings or changes while it is suspended. If you think this is a mistake, contact ServiTrust support.</p>
          <form action={signOut}><SubmitButton pendingLabel="Logging out…" className="st-btn st-outline">Log out</SubmitButton></form>
        </div>
      </main>
    </>
  );
}
