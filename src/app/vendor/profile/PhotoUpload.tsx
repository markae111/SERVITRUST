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
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <div className="r">
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt={`${name} display picture`} style={{ width: 88, height: 88, borderRadius: 44, objectFit: "cover" }} />
      ) : (
        <div style={{ width: 88, height: 88, borderRadius: 44, background: "var(--on-dark)", display: "grid", placeItems: "center", fontWeight: 700, color: "var(--ink-700)", fontSize: 28 }} role="img" aria-label="Photo preview">{ini}</div>
      )}
      <div><b>Profile photo or logo</b>
        <p className="m" style={{ margin: "2px 0 8px" }}>Customers see this on your vendor page. JPG or PNG, up to 5 MB</p>
        <label className="o" style={{ display: "inline-flex", alignItems: "center", cursor: "pointer" }}>{busy ? "Uploading..." : "Upload photo"}
          <input id="photo-file" ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
        </label>
        {error ? <span className="field-err" role="alert" style={{ display: "block" }}>{error}</span> : null}
      </div>
    </div>
  );
}
