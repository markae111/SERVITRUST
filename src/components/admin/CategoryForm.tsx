"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { saveCategory } from "@/app/admin/manage";

// Name and icon for a category. The icon goes to the public category-icons bucket, then its path is saved.
export function CategoryForm({ id, name: initial, active, modal }: { id: number | null; name: string; active: boolean; modal?: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(initial);
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setErr("");
    if (name.trim().length < 2) return setErr("Enter a category name.");
    if (file && (!["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(file.type) || file.size > 1024 * 1024)) return setErr("The icon must be a PNG, JPG, WebP or SVG file up to 1 MB.");
    setBusy(true);
    let icon: string | null = null;
    if (file) {
      const ext = file.type === "image/svg+xml" ? "svg" : file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      icon = `${crypto.randomUUID()}.${ext}`;
      const up = await createClient().storage.from("category-icons").upload(icon, file, { contentType: file.type });
      if (up.error) { setBusy(false); return setErr("The icon upload failed. Check your connection and try again."); }
    }
    const r = await saveCategory(id, name.trim(), active, icon);
    setBusy(false);
    if (r.error) return setErr(r.error);
    router.push("/admin/categories?done=" + encodeURIComponent(id ? "Category saved." : "Category added."));
    router.refresh();
  }
  const body = (
    <>
      <label className="m">Name<input className={`i${err && !name.trim() ? " bad" : ""}`} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="m">Icon<input className="i" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
      {err ? <span className="field-err" role="alert">{err}</span> : null}
    </>
  );
  if (!modal) return <>{body}<div><button type="button" className="b p" disabled={busy} onClick={() => void save()}>{busy ? "Saving..." : "Save category"}</button></div></>;
  return (
    <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label="Edit category">
      <h2>Edit category</h2>{body}
      <div className="r" style={{ justifyContent: "flex-end" }}>
        <button type="button" className="o" onClick={() => router.push("/admin/categories")}>Cancel</button>
        <button type="button" className="b p" disabled={busy} onClick={() => void save()}>{busy ? "Saving..." : "Save category"}</button>
      </div>
    </div></div>
  );
}
