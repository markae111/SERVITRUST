"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { PHOTO_TYPES } from "@/lib/photos";
import { saveService } from "@/app/vendor/services/actions";

export type Svc = { id?: string; name: string; price: number | null; duration: number | null; description: string; included: string; warranty: number };
export const DURATIONS: [number, string][] = [[30, "30 min"], [60, "1 hr"], [120, "2 hrs"], [180, "3 hrs"], [240, "Half day"], [480, "Full day"]];
export const durLabel = (m: number | null) => (m == null ? "Not set" : (DURATIONS.find((d) => d[0] === m)?.[1] ?? `${m} min`));

// "New service" and "Edit service" from the UI, as a window over the page.
export function ServiceModal({ userId, value }: { userId: string; value?: Svc }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fe, setFe] = useState<Record<string, string>>({});
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(null); setFe({});
    const fd = new FormData(e.currentTarget);
    const file = fd.get("photo") as File | null;
    fd.delete("photo");
    if (file && file.size > 0) {
      if (!PHOTO_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) { setFe({ photo: "Use a JPG or PNG picture up to 5 MB." }); return; }
    }
    setBusy(true);
    try {
      if (file && file.size > 0) {
        const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const path = `${userId}/${crypto.randomUUID()}.${ext}`;
        const up = await createClient().storage.from("service-photos").upload(path, file, { contentType: file.type });
        if (up.error) { setErr("We could not upload the photo. Please try again."); setBusy(false); return; }
        fd.set("photo_path", path);
      }
      const r = await saveService({}, fd);
      if (!r.saved) { setFe(r.fieldErrors ?? {}); setErr(r.error ?? null); setBusy(false); return; }
      router.push(`/vendor/services?done=${encodeURIComponent(value?.id ? "Service saved." : "Service added.")}`);
      router.refresh();
    } catch {
      setErr("We could not save. Check your internet connection and try again.");
      setBusy(false);
    }
  }
  return (
    <div className="modal-back"><div className="modal" role="dialog" aria-modal="true" aria-label={value?.id ? "Edit service" : "New service"} style={{ maxHeight: "90vh", overflowY: "auto" }}>
      <h2>{value?.id ? "Edit service" : "New service"}</h2>
      <form className="g" onSubmit={onSubmit} noValidate>
        {value?.id ? <input type="hidden" name="id" value={value.id} /> : null}
        {err ? <div className="banner err" role="alert"><div><b>Not saved</b>{err}</div></div> : null}
        <label className="m">Service name<input className={`i ${fe.name ? "bad" : ""}`} name="name" defaultValue={value?.name ?? ""} maxLength={100} />{fe.name ? <span className="field-err" role="alert">{fe.name}</span> : null}</label>
        <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <label className="m">Duration<select className="i" name="duration_minutes" defaultValue={String(value?.duration ?? 60)}>{DURATIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="m">Starting price (&#8358;)<input className={`i ${fe.starting_price ? "bad" : ""}`} name="starting_price" inputMode="numeric" defaultValue={value?.price ?? ""} />{fe.starting_price ? <span className="field-err" role="alert">{fe.starting_price}</span> : null}</label>
        </div>
        <label className="m">Description<textarea className="i" name="description" rows={3} maxLength={500} defaultValue={value?.description ?? ""} /></label>
        <label className="m">What is included (one item per line)<textarea className="i" name="included" rows={3} defaultValue={value?.included ?? ""} placeholder={"Example: Replace the leaking pipe\nTest for leaks after fitting"} /><span className="m">Customers see this when they book. They can change it before you answer their offer.</span></label>
        <label className="m">Warranty (days)<input className={`i ${fe.warranty_days ? "bad" : ""}`} name="warranty_days" inputMode="numeric" maxLength={3} defaultValue={value?.warranty ?? 14} /><span className="m">How long you guarantee the work after the customer confirms. Type 0 for no warranty. Up to 365 days.</span>{fe.warranty_days ? <span className="field-err" role="alert">{fe.warranty_days}</span> : null}</label>
        <label className="m">Service photo (optional)<input className="i" type="file" name="photo" accept="image/png,image/jpeg" /><span className="m">JPG or PNG, up to 5 MB. Shown to customers on your vendor page.</span>{fe.photo ? <span className="field-err" role="alert">{fe.photo}</span> : null}</label>
        <div className="r"><Link className="o" href="/vendor/services" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Cancel</Link><button className="b p" type="submit" disabled={busy}>{busy ? "Saving…" : "Save service"}</button></div>
      </form>
    </div></div>
  );
}
