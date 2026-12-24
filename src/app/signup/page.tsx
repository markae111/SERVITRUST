import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { createClient } from "@/lib/supabase/server";
import { SignupForm } from "./SignupForm";
import { loadAreaGroups } from "@/lib/availableAreas";

export const metadata = { title: "Create an account · ServiTrust" };

export default async function SignupPage() {
  // The category list is public, so signed-out visitors can read it.
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories").select("id, name").eq("active", true).order("name");
  const areaGroups = await loadAreaGroups();
  return (
    <AuthShell wide>
      <div className="st-card">
        <h1 className="st-title">Create an account</h1>
        <SignupForm categories={data ?? []} areaGroups={areaGroups} loadError={error ? error.message : null} />
        <p className="st-muted">
          Already have an account?{" "}
          <Link href="/login" style={{ color: "var(--primary)", fontWeight: 700, textDecoration: "underline" }}>Log in</Link>
        </p>
      </div>
    </AuthShell>
  );
}
