"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const TYPES = ["image/jpeg", "image/png", "application/pdf"];

// Uploads straight to the private vendor-documents bucket, inside the vendor's own folder.
export function IdUpload({ userId }: { userId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!TYPES.includes(file.type)) return setError("Upload a JPG, PNG or PDF file.");
    if (file.size > 5 * 1024 * 1024) return setError("The file is too big. The limit is 5 MB.");
    setBusy(true);
    const supabase = createClient();
    const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
    const path = `${userId}/id-${Date.now()}.${ext}`;
    const up = await supabase.storage.from("vendor-documents").upload(path, file, { contentType: file.type });
    if (up.error) {
      setBusy(false);
      return setError("The upload failed. Check your connection and try again.");
    }
    const ins = await supabase.from("vendor_documents").insert({ vendor_id: userId, kind: "id", path });
    setBusy(false);
    if (ins.error) return setError("We saved the file but could not record it. Please try again.");
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <div className="st-stack" style={{ gap: 8 }}>
      <label className="st-field" htmlFor="id-file">
        Photo or scan of your ID
        <input
          id="id-file"
          ref={input}
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          className="st-input"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
        <span className="st-help">JPG, PNG or PDF, up to 5 MB. Only you and ServiTrust admins can see it.</span>
      </label>
      {busy ? <p role="status" className="st-row st-muted"><span className="st-spin" aria-hidden="true" /> Uploading…</p> : null}
      {error ? <p className="st-err" role="alert">{error}</p> : null}
    </div>
  );
}
