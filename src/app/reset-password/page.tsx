import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { createClient } from "@/lib/supabase/server";
import { ResetForm } from "./ResetForm";

export const metadata = { title: "New password · ServiTrust" };

export default async function ResetPage() {
  // The reset link signs the person in temporarily. Without it there is nothing to reset.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?link=expired");
  return (
    <AuthShell>
      <div className="st-card">
        <h1 className="st-title">Choose a new password</h1>
        <ResetForm />
      </div>
    </AuthShell>
  );
}
