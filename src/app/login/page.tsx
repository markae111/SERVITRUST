import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Log in · ServiTrust" };

export default async function LoginPage(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  return (
    <AuthShell>
      <div className="st-card">
        <div>
          <h1 className="st-title">Welcome back</h1>
          <p className="st-muted">Log in to your account</p>
        </div>
        <LoginForm reset={sp.reset === "1"} expired={sp.link === "expired"} />
        <p className="st-muted">
          New to ServiTrust?{" "}
          <Link href="/signup" style={{ color: "var(--primary)", fontWeight: 700, textDecoration: "underline" }}>Create an account</Link>
        </p>
      </div>
    </AuthShell>
  );
}
