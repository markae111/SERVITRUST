"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { recordProof } from "@/app/bookings/jobActions";
import { PHOTO_TYPES } from "@/lib/photos";

// One column of "Proof of work": the photos so far and a button to add another. Photos are private and cannot be edited or deleted.
export function ProofBox({ bookingId, userId, kind, urls, canAdd }: { bookingId: number; userId: string; kind: "before" | "after"; urls: string[]; canAdd: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setMsg(null);
    if (!PHOTO_TYPES.includes(f.type)) { setMsg("Choose a JPG, PNG or WebP picture."); return; }
    if (f.size > 5 * 1024 * 1024) { setMsg("The picture is too big. The limit is 5 MB."); return; }
    setBusy(true);
    try {
      const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/${bookingId}/${kind}-${crypto.randomUUID()}.${ext}`;
      const up = await createClient().storage.from("job-proofs").upload(path, f, { contentType: f.type });
      if (up.error) throw up.error;
      const r = await recordProof(bookingId, kind, path);
      if (r.error) { setMsg(r.error); return; }
      if (input.current) input.current.value = "";
      router.refresh();
    } catch {
      setMsg("The upload failed. Check your internet connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="g">
      <b>{kind === "before" ? "Before" : "After"}</b>
      {urls.length ? (
        <div className="g" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {urls.map((u, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={u} alt={`${kind} photo ${i + 1}`} style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)" }} />
          ))}
        </div>
      ) : <div className="ph ph-gallery" role="img" aria-label={`${kind} photo`}>No photo yet</div>}
      {canAdd ? (
        <>
          <label className="o" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: busy ? "wait" : "pointer" }}>{busy ? "Uploading…" : `Add ${kind} photo`}
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={onFile} disabled={busy} style={{ position: "absolute", width: 1, height: 1, opacity: 0 }} />
          </label>
          {msg ? <span className="field-err" role="alert">{msg}</span> : null}
        </>
      ) : null}
    </div>
  );
}
