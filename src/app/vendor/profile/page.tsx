import { VendorShell } from "@/components/VendorShell";
import { createClient } from "@/lib/supabase/server";
import { getVendorState, requireRole } from "@/lib/session";
import { ProfileForm } from "./ProfileForm";
import { IdUpload } from "./IdUpload";
import { SubmitReview } from "./SubmitReview";
import { PhotoUpload } from "./PhotoUpload";
import { vendorPhotoUrl } from "@/components/Avatar";

export const metadata = { title: "Profile and verification · ServiTrust" };

export default async function VendorProfilePage() {
  const s = await requireRole("vendor");
  const v = await getVendorState();
  const supabase = await createClient();

  const [{ data: categories }, { data: row }, { data: docs }] = await Promise.all([
    supabase.from("categories").select("id, name").eq("active", true).order("name"),
    supabase.from("vendors").select("business_name, category_id, city, bio, starting_price").eq("id", s.id).maybeSingle(),
    supabase.from("vendor_documents").select("id, kind, created_at").eq("vendor_id", s.id).order("created_at", { ascending: false }),
  ]);

  // Separate query: if the photo column is missing the rest of the page still works.
  const { data: ph } = await supabase.from("vendors").select("photo_path").eq("id", s.id).maybeSingle();
  const photoPath: string | null = ph?.photo_path ?? null;
  const photoUrl = await vendorPhotoUrl(photoPath);

  const editableForReview = v.exists && (v.status === "pending" || v.status === "rejected");
  const submitted = v.status === "pending" && !!v.submittedAt;
  const hasId = (docs ?? []).some((d) => d.kind === "id");

  return (
    <VendorShell>
      <h1 className="st-title">Profile and verification</h1>

      {v.status === "rejected" ? (
        <div className="st-banner err" role="status"><b>Your application needs changes</b>{v.rejectionReason || "No reason was given."}</div>
      ) : null}
      {submitted ? (
        <div className="st-banner info" role="status"><b>Under review</b>You can still edit your profile. An admin will check it soon.</div>
      ) : null}
      {v.status === "approved" ? <div className="st-banner ok" role="status"><b>Approved</b>Your profile is live.</div> : null}

      <div className="st-card">
        <h2 className="st-h3">Business details</h2>
        <ProfileForm
          categories={categories ?? []}
          values={{
            business_name: row?.business_name ?? "",
            category_id: row?.category_id ?? null,
            city: row?.city ?? "",
            bio: row?.bio ?? "",
            starting_price: row?.starting_price ?? null,
          }}
        />
      </div>

      {v.exists ? (
        <div className="st-card">
          <h2 className="st-h3">Display picture</h2>
          <PhotoUpload userId={s.id} currentPath={photoPath} currentUrl={photoUrl} name={row?.business_name ?? s.fullName} />
        </div>
      ) : null}

      {v.exists ? (
        <div className="st-card">
          <h2 className="st-h3">Verification</h2>
          {hasId ? <span className="st-tag ok" style={{ justifySelf: "start" }}>ID uploaded</span> : <span className="st-tag warn" style={{ justifySelf: "start" }}>ID needed</span>}
          {editableForReview ? <IdUpload userId={s.id} /> : null}
          {editableForReview && !submitted ? (
            <SubmitReview label={v.status === "rejected" ? "Resubmit for review" : "Submit for review"} />
          ) : null}
        </div>
      ) : (
        <div className="st-banner info"><b>Next step</b>Save your business details first. Then you can upload your ID and submit.</div>
      )}
    </VendorShell>
  );
}
