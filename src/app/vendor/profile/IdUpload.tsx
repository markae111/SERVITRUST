"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const TYPES = ["image/jpeg", "image/png", "application/pdf"];

// The UI's "Upload a document" modal. Uploads to the private vendor-documents bucket, inside the vendor's own folder.
export type DocKind = "business_registration" | "id";
export const DOC_LABEL: Record<DocKind, string> = { id: "Government ID", business_registration: "Trade licence" };

// Each document has its own upload button on the profile page, so the type is fixed here.
export function IdUpload({ userId, kind }: { userId: string; kind: DocKind }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => router.push("/vendor/profile");

  async function send() {
    setError(null);
    if (!file) return setError("Choose a file to upload.");
    if (!TYPES.includes(file.type)) return setError("Upload a JPG, PNG or PDF file.");
    if (file.size > 5 * 1024 * 1024) return setError("The file is too big. The limit is 5 MB.");
    setBusy(true);
    const supabase = createClient();
    const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
    const path = `${userId}/${kind === "id" ? "id" : "licence"}-${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from("vendor-documents").upload(path, file, { contentType: file.type });
    if (up.error) { setBusy(false); return setError("The upload failed. Check your connection and try again."); }
    const ins = await supabase.from("vendor_documents").insert({ vendor_id: userId, kind, path });
    setBusy(false);
    if (ins.error) return setError("We saved the file but could not record it. Please try again.");
    router.push("/vendor/profile?done=" + encodeURIComponent(`Your ${DOC_LABEL[kind].toLowerCase()} was uploaded.`));
    router.refresh();
  }

  return (
    <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label={`Upload ${DOC_LABEL[kind]}`}>
      <h2>Upload your {DOC_LABEL[kind]}</h2>
      <p>Choose a clear photo or scan. JPG, PNG or PDF, up to 5 MB.</p>
      <label className="m">{DOC_LABEL[kind]}
        <input className={`i${error ? " field-err-i" : ""}`} type="file" accept="image/png,image/jpeg,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        {error ? <span className="field-err" role="alert">{error}</span> : null}
      </label>
      <div className="r" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="o" onClick={close} disabled={busy}>Cancel</button>
        <button type="button" className="b p" onClick={() => void send()} disabled={busy}>{busy ? "Uploading..." : "Send for review"}</button>
      </div>
    </div></div>
  );
}
