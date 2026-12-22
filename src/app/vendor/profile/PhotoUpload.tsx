"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

// Uploads the display picture to the public vendor-photos bucket, in the vendor's own folder,
// then saves its path on the vendor row and removes the previous file.
export function PhotoUpload({ userId, currentPath, currentUrl, name }: { userId: string; currentPath: string | null; currentUrl: string | null; name: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!TYPES.includes(file.type)) return setError("Choose a JPG, PNG or WebP picture.");
    if (file.size > 5 * 1024 * 1024) return setError("The picture is too big. The limit is 5 MB.");
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return setError("You appear to be offline. Check your internet connection, then try again.");
    }
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    try {
      const supabase = createClient();
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/avatar-${Date.now()}.${ext}`;
      const up = await supabase.storage.from("vendor-photos").upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      const save = await supabase.from("vendors").update({ photo_path: path }).eq("id", userId);
      if (save.error) throw save.error;
      if (currentPath) await supabase.storage.from("vendor-photos").remove([currentPath]);
      if (input.current) input.current.value = "";
      router.refresh();
    } catch {
      setPreview(null);
      setError("The upload failed. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ?? currentUrl;
  return (
    <div className="st-row" style={{ alignItems: "flex-start", gap: 20 }}>
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt={`${name} display picture`} style={{ width: 96, height: 96, borderRadius: "50%", objectFit: "cover", background: "var(--sand-100)" }} />
      ) : (
        <span aria-hidden="true" style={{ width: 96, height: 96, borderRadius: "50%", display: "grid", placeItems: "center", background: "var(--sand-100)", color: "var(--ink-600)", fontSize: 14, textAlign: "center" }}>No picture</span>
      )}
      <div className="st-stack" style={{ gap: 8, flex: 1, minWidth: 220 }}>
        <label className="st-field" htmlFor="photo-file">
          {currentPath ? "Change your display picture" : "Add a display picture"}
          <input id="photo-file" ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="st-input" disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          <span className="st-help">JPG, PNG or WebP, up to 5 MB. Customers see this picture on your profile. A clear photo of you or your logo works best.</span>
        </label>
        {busy ? <p role="status" className="st-row st-muted"><span className="st-spin" aria-hidden="true" /> Uploading…</p> : null}
        {error ? <p className="st-err" role="alert">{error}</p> : null}
      </div>
    </div>
  );
}
