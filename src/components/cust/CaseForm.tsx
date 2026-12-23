"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { reportCase, warrantyClaim } from "@/app/customer/actions";
import { uploadBookingPhotos } from "@/lib/photos";

export type Reason = { value: string; label: string };

// The "Report a problem" and "Report a problem with the work" forms from the UI. Photos go up after the report is saved.
export function CaseForm({ kind, bookingId, userId, bookingLabel, reasons, reasonLabel, placeholder, photoLabel, submitLabel, cancelHref, sentHref }: {
  kind: "report" | "warranty"; bookingId: number; userId: string; bookingLabel: string; reasons: Reason[]; reasonLabel: string;
  placeholder: string; photoLabel: string; submitLabel: string; cancelHref: string; sentHref: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fe, setFe] = useState<Record<string, string>>({});
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null); setFe({});
    const form = e.currentTarget;
    const fd = new FormData(form);
    const files = (fd.getAll("photos") as File[]).filter((f) => f && f.size > 0);
    fd.delete("photos");
    setBusy(true);
    try {
      const res = await (kind === "report" ? reportCase(fd) : warrantyClaim(fd));
      if (!res.ok) { setFe(res.fieldErrors ?? {}); setError(res.error ?? null); setBusy(false); return; }
      const warn = await uploadBookingPhotos(userId, bookingId, kind, files);
      router.push(warn ? `${sentHref}?photos=failed` : sentHref);
    } catch {
      setError("We could not send this. Check your internet connection and try again.");
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="g" noValidate>
      <input type="hidden" name="booking_id" value={bookingId} />
      {error ? <div className="banner err" role="alert"><div><b>Not sent</b>{error}</div></div> : null}
      <label className="m">Booking<select className="i" disabled><option>{bookingLabel}</option></select></label>
      <label className="m">{reasonLabel}
        <select className="i" name="reason" defaultValue={reasons[0].value}>{reasons.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
        {fe.reason ? <span className="field-err" role="alert">{fe.reason}</span> : null}
      </label>
      <label className="m">{kind === "report" ? "What happened?" : "What happened?"}
        <textarea className="i" name="details" rows={5} placeholder={placeholder} />
        {fe.details ? <span className="field-err" role="alert">{fe.details}</span> : null}
      </label>
      <label className="m">{photoLabel}<input className="i" type="file" name="photos" accept="image/*" multiple /></label>
      <div className="r">
        <button className="b p" type="submit" disabled={busy}>{busy ? "Sending…" : submitLabel}</button>
        <Link className="o" href={cancelHref} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Cancel</Link>
      </div>
    </form>
  );
}
