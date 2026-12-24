import Link from "next/link";
import { VendorShell } from "@/components/VendorShell";
import { createClient } from "@/lib/supabase/server";
import { getVendorState, requireRole } from "@/lib/session";
import { ProfileForm } from "./ProfileForm";
import { IdUpload, type DocKind } from "./IdUpload";
import { SubmitReview } from "./SubmitReview";
import { PhotoUpload } from "./PhotoUpload";
import { GalleryManager } from "./GalleryManager";
import { vendorPhotoUrl } from "@/components/Avatar";
import { when } from "@/lib/bookings";
import { loadAreaGroups } from "@/lib/availableAreas";

export const metadata = { title: "Profile and verification · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function VendorProfilePage(props: PageProps<"/vendor/profile">) {
  const sp = await props.searchParams;
  const s = await requireRole("vendor");
  const v = await getVendorState();
  const supabase = await createClient();

  const [{ data: categories }, { data: row }, { data: docs }, { data: ph }, { data: ex }, { data: gal }, { data: pc }] = await Promise.all([
    supabase.from("categories").select("id, name").eq("active", true).order("name"),
    supabase.from("vendors").select("business_name, category_id, city, bio, starting_price").eq("id", s.id).maybeSingle(),
    supabase.from("vendor_documents").select("id, kind, created_at").eq("vendor_id", s.id).order("created_at", { ascending: false }),
    supabase.from("vendors").select("photo_path").eq("id", s.id).maybeSingle(),
    supabase.from("vendors").select("state, areas, call_out_fee, extra_hour_rate").eq("id", s.id).maybeSingle(),
    supabase.from("vendor_gallery").select("id, path, caption").eq("vendor_id", s.id).order("sort_order").order("created_at"),
    supabase.from("profile_contacts").select("phone").eq("id", s.id).maybeSingle(),
  ]);
  const areaGroups = await loadAreaGroups();
  const photoPath: string | null = ph?.photo_path ?? null;
  const photoUrl = await vendorPhotoUrl(photoPath);
  const galleryItems = (gal ?? []).map((g) => ({ id: g.id as string, path: g.path as string, caption: (g.caption as string | null) ?? "", url: supabase.storage.from("vendor-photos").getPublicUrl(g.path as string).data.publicUrl }));

  const editable = v.exists && (v.status === "pending" || v.status === "rejected");
  const submitted = v.status === "pending" && !!v.submittedAt;
  const approved = v.status === "approved";
  const rejected = v.status === "rejected";
  const latest = (kind: DocKind) => (docs ?? []).find((d) => d.kind === kind);
  // Per-document status is worked out from the vendor's overall status.
  const docRow = (label: string, kind: DocKind) => {
    const d = latest(kind);
    if (!d) return { label, kind, cls: "t t-warn", text: "Not uploaded", note: "Upload a clear photo or scan." };
    if (approved) return { label, kind, cls: "t t-ok", text: "Approved", note: "Checked by the ServiTrust team" };
    if (rejected) return { label, kind, cls: "t t-no", text: "Needs changes", note: v.rejectionReason || "Please upload a clearer copy." };
    if (submitted) return { label, kind, cls: "t t-info", text: "In review", note: `Submitted ${when(d.created_at as string)}` };
    return { label, kind, cls: "t t-info", text: "Uploaded", note: `Uploaded ${when(d.created_at as string)}. Submit for review when you are ready.` };
  };
  const rows = [docRow("Government ID", "id"), docRow("Trade licence", "business_registration")];
  const head2 = approved ? { cls: "t t-ok", label: "Verified", text: "Customers can see your Verified badge." }
    : rejected ? { cls: "t t-no", label: "Needs changes", text: "Fix the documents below and send them again." }
    : submitted ? { cls: "t t-info", label: "In review", text: "We are checking your documents." }
    : { cls: "t t-warn", label: "Not verified yet", text: "Upload your documents to get your Verified badge." };
  const done = one(sp.done);

  return (
    <VendorShell active="profile">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Profile and verification</h1>
      {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
      {!v.exists ? <div className="banner info" role="note"><div><b>Next step</b>Save your business details first. Then you can upload your documents and submit.</div></div> : null}
      {v.exists ? (
        <div className="c g" style={{ gap: 12 }}>
          <div className="r" style={{ justifyContent: "space-between" }}>
            <div><span className={head2.cls}>{head2.label}</span><p className="m" style={{ margin: "8px 0 0" }}>{head2.text}</p></div>
          </div>
          {rejected ? <div className="banner err" role="alert"><div><b>Reason from the ServiTrust team</b>{v.rejectionReason || "No reason was given."}</div></div> : null}
          {submitted ? <div className="banner info" role="status"><div><b>We are reviewing your documents</b>This usually takes 1 to 2 working days. You can keep editing your profile meanwhile. You will get a notification when it is done.</div></div> : null}
          <table className="tb"><thead><tr><th scope="col">Document</th><th scope="col">Status</th><th scope="col">Note</th><th scope="col">Upload</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.label}><td data-label="Document">{r.label}</td><td data-label="Status"><span className={r.cls}>{r.text}</span></td><td data-label="Note">{r.note}</td><td data-label="Upload"><Link className="o" href={`/vendor/profile?up=${r.kind}`} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>{r.text === "Not uploaded" ? "Upload" : "Replace"}</Link></td></tr>)}</tbody></table>
          {editable && !submitted ? <SubmitReview label={rejected ? "Resubmit for review" : "Submit for review"} /> : null}
        </div>
      ) : null}
      {(one(sp.up) === "id" || one(sp.up) === "business_registration") && v.exists ? <IdUpload userId={s.id} kind={one(sp.up) as DocKind} key={one(sp.up)} /> : null}
      <div className="c g"><h2 className="h2" style={{ margin: 0 }}>Business profile</h2>
        {v.exists ? <PhotoUpload userId={s.id} currentPath={photoPath} currentUrl={photoUrl} name={row?.business_name ?? s.fullName} /> : null}
        <ProfileForm
          categories={categories ?? []}
          areaGroups={areaGroups}
          values={{
            business_name: row?.business_name ?? "",
            category_id: row?.category_id ?? null,
            city: row?.city ?? "",
            bio: row?.bio ?? "",
            starting_price: row?.starting_price ?? null,
            state: ex?.state ?? "",
            areas: (ex?.areas as string[] | null) ?? [],
            call_out_fee: ex?.call_out_fee ?? null,
            extra_hour_rate: ex?.extra_hour_rate ?? null,
            phone: pc?.phone ?? "",
          }}
        />
        {v.exists ? <div className="g" style={{ gap: 8 }}><h3 style={{ margin: 0 }}>Work gallery</h3><GalleryManager userId={s.id} items={galleryItems} /></div> : null}
      </div>
    </VendorShell>
  );
}
