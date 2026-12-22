import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "./ForgotForm";

export const metadata = { title: "Forgot password · ServiTrust" };

export default function ForgotPage() {
  return (
    <AuthShell>
      <div className="st-card">
        <div>
          <h1 className="st-title">Reset your password</h1>
          <p className="st-muted">Enter your email and we will send you a link.</p>
        </div>
        <ForgotForm />
        <Link href="/login" className="st-muted" style={{ textDecoration: "underline" }}>Back to log in</Link>
      </div>
    </AuthShell>
  );
}
