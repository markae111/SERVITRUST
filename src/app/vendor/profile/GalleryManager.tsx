"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 12;
type Item = { id: string; path: string; caption: string; url: string };

// Photos of finished work, shown on the vendor's public profile. Files go in the vendor's own folder of the public vendor-photos bucket.
export function GalleryManager({ userId, items }: { userId: string; items: Item[] }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caption, setCaption] = useState("");

  async function add(file: File) {
    setError(null);
    if (items.length >= MAX) return setError(`You can add up to ${MAX} photos. Remove one first.`);
    if (!TYPES.includes(file.type)) return setError("Choose a JPG, PNG or WebP picture.");
    if (file.size > 5 * 1024 * 1024) return setError("The picture is too big. The limit is 5 MB.");
    setBusy(true);
    try {
      const supabase = createClient();
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/gallery/${Date.now()}.${ext}`;
      const up = await supabase.storage.from("vendor-photos").upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      const ins = await supabase.from("vendor_gallery").insert({ vendor_id: userId, path, caption: caption.trim() || null, sort_order: items.length });
      if (ins.error) { await supabase.storage.from("vendor-photos").remove([path]); throw ins.error; }
      setCaption("");
      if (input.current) input.current.value = "";
      router.refresh();
    } catch {
      setError("The upload failed. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(it: Item) {
    setError(null);
    setBusy(true);
    try {
      const supabase = createClient();
      const del = await supabase.from("vendor_gallery").delete().eq("id", it.id);
      if (del.error) throw del.error;
      await supabase.storage.from("vendor-photos").remove([it.path]);
      router.refresh();
    } catch {
      setError("We could not remove that photo. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="g">
      <p className="m">Show customers your finished work. Add up to {MAX} photos. They appear in the Work gallery on your profile.</p>
      {items.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(140px,1fr))", gap: 12 }}>
          {items.map((it) => (
            <figure key={it.id} style={{ margin: 0, display: "grid", gap: 6 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.url} alt={it.caption || "Finished work"} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: 8, background: "var(--sand-100)" }} />
              {it.caption ? <figcaption className="m" style={{ fontSize: 13 }}>{it.caption}</figcaption> : null}
              <button type="button" className="o" disabled={busy} onClick={() => void remove(it)}>Remove</button>
            </figure>
          ))}
        </div>
      ) : <p className="m">No photos yet.</p>}
      <label className="m" htmlFor="gal-caption">
        Caption for the next photo (optional)
        <input id="gal-caption" className="i" maxLength={120} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Kitchen sink repair, Ugbowo" disabled={busy} />
      </label>
      <label className="m" htmlFor="gal-file">
        Add a photo
        <input id="gal-file" ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="i" disabled={busy || items.length >= MAX}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void add(f); }} />
        <span className="m">JPG, PNG or WebP, up to 5 MB.</span>
      </label>
      {busy ? <p role="status" className="r m"><span className="st-spin" aria-hidden="true" /> Working…</p> : null}
      {error ? <p className="field-err" role="alert">{error}</p> : null}
    </div>
  );
}
