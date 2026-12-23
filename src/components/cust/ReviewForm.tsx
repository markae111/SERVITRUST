"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { postReview } from "@/app/customer/actions";
import { uploadBookingPhotos } from "@/lib/photos";

// "Review {vendor}" from the UI: stars, comments and photos. Also used to edit a review inside its 7 days.
export function ReviewForm({ bookingId, userId, reviewId, rating, comment, label }: { bookingId: number; userId: string; reviewId?: string; rating?: number; comment?: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fe, setFe] = useState<Record<string, string>>({});
  const [warn, setWarn] = useState(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErr(null); setFe({}); setWarn(false);
    const fd = new FormData(e.currentTarget);
    const files = (fd.getAll("photos") as File[]).filter((f) => f && f.size > 0);
    fd.delete("photos");
    setBusy(true);
    try {
      const res = await postReview(fd);
      if (!res.ok) { setFe(res.fieldErrors ?? {}); setErr(res.error ?? null); setBusy(false); return; }
      if (files.length && !reviewId) { const w = await uploadBookingPhotos(userId, bookingId, "review", files); if (w) setWarn(true); }
      router.push("/customer/reviews?done=" + (reviewId ? "edited" : "posted"));
      router.refresh();
    } catch {
      setErr("We could not save your review. Check your internet connection and try again.");
      setBusy(false);
    }
  }
  const idp = reviewId ? "e" : "n";
  return (
    <form onSubmit={onSubmit} className="g" noValidate>
      <input type="hidden" name="booking_id" value={bookingId} />
      {reviewId ? <input type="hidden" name="review_id" value={reviewId} /> : null}
      {err ? <div className="banner err" role="alert"><div><b>Review not saved</b>{err}</div></div> : null}
      {warn ? <div className="banner warn" role="status"><div><b>Some photos were not added</b>Use JPG, PNG or WebP pictures up to 5 MB each.</div></div> : null}
      <div className="g" style={{ gap: 6 }}>
        <span className="m" id={`${idp}-rate-l`}>Rating</span>
        <div className="rate" role="radiogroup" aria-labelledby={`${idp}-rate-l`}>
          {[5, 4, 3, 2, 1].map((n) => (<span key={n} style={{ display: "contents" }}><input type="radio" id={`${idp}rt${n}`} name="rate" value={n} defaultChecked={n === (rating ?? 5)} /><label htmlFor={`${idp}rt${n}`} aria-label={`${n} out of 5`} /></span>))}
        </div>
        {fe.rating ? <span className="field-err" role="alert">{fe.rating}</span> : null}
      </div>
      <label className="m">Your comments<textarea className="i" name="comment" rows={4} maxLength={2000} defaultValue={comment ?? ""} /></label>
      {reviewId ? null : <label className="m">Add photos<input className="i" type="file" name="photos" accept="image/*" multiple /></label>}
      <div className="r"><button className="b p" type="submit" disabled={busy}>{busy ? "Saving…" : reviewId ? "Save changes" : "Submit review"}</button>{reviewId ? <button className="o" type="button" onClick={() => router.push("/customer/reviews")}>Cancel</button> : null}</div>
      <span className="sr-only">{label}</span>
    </form>
  );
}
