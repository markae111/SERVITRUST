"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { createClient } from "@/lib/supabase/client";
import type { BookingState } from "./actions";
import { customerConfirm, leaveReview, recordProof, replyToReview, reportProblem, vendorArrived, vendorCancel, vendorComplete } from "./jobActions";
import { KeepForm } from "@/components/KeepForm";

const gArrived = guard<BookingState>(vendorArrived);
const gComplete = guard<BookingState>(vendorComplete);
const gCancel = guard<BookingState>(vendorCancel);
const gConfirm = guard<BookingState>(customerConfirm);
const gReport = guard<BookingState>(reportProblem);
const gReview = guard<BookingState>(leaveReview);
const gReply = guard<BookingState>(replyToReview);

const Done = ({ text }: { text?: string }) => (text ? <div className="st-banner ok" role="status"><b>Done</b>{text}</div> : null);
const Hidden = ({ id }: { id: number }) => <input type="hidden" name="booking_id" value={id} />;

function OneButton({ id, action, label, pending, className = "st-btn st-primary", help }: {
  id: number; action: (p: BookingState, f: FormData) => Promise<BookingState>; label: string; pending: string; className?: string; help?: string;
}) {
  const [s, run, runPending] = useActionState<BookingState, FormData>(action, {});
  return (
    <KeepForm action={run} pending={runPending} className="st-stack" style={{ gap: 8 }}>
      <Hidden id={id} />
      <Done text={s.done} />
      <FormError error={s.error} network={s.network} title="Not done" />
      <SubmitButton pendingLabel={pending} className={className}>{label}</SubmitButton>
      {help ? <p className="st-help">{help}</p> : null}
    </KeepForm>
  );
}

export function VendorJobActions({ id, status, arrived }: { id: number; status: string; arrived: boolean }) {
  const [c, cancel, cancelPending] = useActionState<BookingState, FormData>(gCancel, {});
  if (status !== "paid" && status !== "complete") return null;
  return (
    <div className="st-card st-stack">
      <h2 className="st-h3">Your job</h2>
      {status === "paid" ? (
        <>
          {!arrived ? (
            <OneButton id={id} action={gArrived} label="I have arrived" pending="Saving…" className="st-btn st-outline"
              help="Tap this when you reach the customer. It counts towards your on-time record. You can use it from 2 hours before the scheduled time." />
          ) : <p><span className="st-tag ok">Arrival recorded</span></p>}
          <OneButton id={id} action={gComplete} label="Mark job complete" pending="Saving…"
            help="Available once the scheduled time has started. The customer then has 24 hours to confirm, or the payment is released to you automatically." />
          <details className="st-card">
            <summary style={{ cursor: "pointer", fontWeight: 700 }}>I cannot do this job (cancel and refund)</summary>
            <KeepForm action={cancel} pending={cancelPending} className="st-stack" style={{ marginTop: 12 }}>
              <Hidden id={id} />
              <Done text={c.done} />
              <FormError error={c.error} network={c.network} title="Not cancelled" />
              <p className="st-muted">The customer is refunded in full. A cancellation lowers your Trust Score.</p>
              <label className="st-field" htmlFor="vc-reason">Reason
                <input id="vc-reason" name="reason" className="st-input" defaultValue={c.fields?.reason ?? ""} placeholder="I am unwell and cannot travel" required />
                {c.fieldErrors?.reason ? <span className="st-err" role="alert">{c.fieldErrors.reason}</span> : null}
              </label>
              <SubmitButton pendingLabel="Cancelling…" className="st-btn st-danger">Cancel this job</SubmitButton>
            </KeepForm>
          </details>
        </>
      ) : <p className="st-muted">Waiting for the customer to confirm. You will be told when the payment is released.</p>}
    </div>
  );
}

export function ConfirmJob({ id }: { id: number }) {
  return <OneButton id={id} action={gConfirm} label="Confirm the job is done and release payment" pending="Releasing…"
    help="Only confirm when you are happy with the work. If something is wrong, report a problem instead." />;
}

const REASONS = ["The job was not done", "The work is poor quality", "The vendor did not arrive", "Something else"];

export function ReportProblem({ id, role }: { id: number; role: "customer" | "vendor" }) {
  const [s, run, runPending] = useActionState<BookingState, FormData>(gReport, {});
  return (
    <details className="st-card">
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>Report a problem</summary>
      <KeepForm action={run} pending={runPending} className="st-stack" style={{ marginTop: 12 }}>
        <Hidden id={id} />
        <input type="hidden" name="role" value={role} />
        <Done text={s.done} />
        <FormError error={s.error} network={s.network} title="Report not sent" />
        <p className="st-muted">The payment is put on hold while ServiTrust looks at both sides.</p>
        <label className="st-field" htmlFor="rp-reason">What went wrong?
          <select id="rp-reason" name="reason" className="st-input" defaultValue={s.fields?.reason ?? ""} required>
            <option value="" disabled>Choose one</option>
            {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          {s.fieldErrors?.reason ? <span className="st-err" role="alert">{s.fieldErrors.reason}</span> : null}
        </label>
        <label className="st-field" htmlFor="rp-details">Tell us more (optional)
          <textarea id="rp-details" name="details" className="st-input" defaultValue={s.fields?.details ?? ""} />
        </label>
        <SubmitButton pendingLabel="Sending…" className="st-btn st-danger">Send report</SubmitButton>
      </KeepForm>
    </details>
  );
}

export function ReviewForm({ id }: { id: number }) {
  const [s, run, runPending] = useActionState<BookingState, FormData>(gReview, {});
  if (s.done) return <div className="st-banner ok" role="status"><b>Thank you</b>{s.done}</div>;
  return (
    <KeepForm action={run} pending={runPending} className="st-card st-stack">
      <h2 className="st-h3">How was the job?</h2>
      <Hidden id={id} />
      <FormError error={s.error} network={s.network} title="Review not sent" />
      <label className="st-field" htmlFor="rv-rating">Rating
        <select id="rv-rating" name="rating" className="st-input" defaultValue={s.fields?.rating ?? ""} required>
          <option value="" disabled>Choose 1 to 5</option>
          <option value="5">5 out of 5 · Excellent</option>
          <option value="4">4 out of 5 · Good</option>
          <option value="3">3 out of 5 · Okay</option>
          <option value="2">2 out of 5 · Poor</option>
          <option value="1">1 out of 5 · Very poor</option>
        </select>
        {s.fieldErrors?.rating ? <span className="st-err" role="alert">{s.fieldErrors.rating}</span> : null}
      </label>
      <label className="st-field" htmlFor="rv-comment">Your comment (optional)
        <textarea id="rv-comment" name="comment" className="st-input" defaultValue={s.fields?.comment ?? ""} placeholder="Arrived on time and fixed the tap quickly" />
      </label>
      <SubmitButton pendingLabel="Sending…" className="st-btn st-primary">Send review</SubmitButton>
    </KeepForm>
  );
}

export function ReplyForm({ reviewId }: { reviewId: string }) {
  const [s, run, runPending] = useActionState<BookingState, FormData>(gReply, {});
  if (s.done) return <p className="st-muted" role="status">{s.done}</p>;
  return (
    <KeepForm action={run} pending={runPending} className="st-stack" style={{ gap: 8 }}>
      <input type="hidden" name="review_id" value={reviewId} />
      <FormError error={s.error} network={s.network} title="Reply not sent" />
      <label className="st-field" htmlFor={`rr-${reviewId}`}>Reply to this review
        <textarea id={`rr-${reviewId}`} name="reply" className="st-input" defaultValue={s.fields?.reply ?? ""} required />
        {s.fieldErrors?.reply ? <span className="st-err" role="alert">{s.fieldErrors.reply}</span> : null}
      </label>
      <SubmitButton pendingLabel="Posting…" className="st-btn st-outline">Post reply</SubmitButton>
    </KeepForm>
  );
}

const TYPES = ["image/jpeg", "image/png", "image/webp"];

// Before and after photos go to the private job-proofs bucket, in the vendor's own folder for this job.
export function ProofUploader({ id, userId }: { id: number; userId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<"before" | "after">("before");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function upload(file: File) {
    setMsg(null);
    if (!TYPES.includes(file.type)) return setMsg({ ok: false, text: "Choose a JPG, PNG or WebP picture." });
    if (file.size > 5 * 1024 * 1024) return setMsg({ ok: false, text: "The picture is too big. The limit is 5 MB." });
    if (typeof navigator !== "undefined" && navigator.onLine === false) return setMsg({ ok: false, text: "You appear to be offline. Check your internet connection, then try again." });
    setBusy(true);
    try {
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${userId}/${id}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const up = await createClient().storage.from("job-proofs").upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      const r = await recordProof(id, kind, path);
      if (r.error) return setMsg({ ok: false, text: r.error });
      setMsg({ ok: true, text: "Photo added." });
      if (input.current) input.current.value = "";
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "The upload failed. Check your internet connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="st-card st-stack">
      <h2 className="st-h3">Photos of the work</h2>
      <p className="st-muted">Photos protect you if there is a disagreement. Add up to 6 before and 6 after.</p>
      <div className="st-grid2">
        <label className="st-field" htmlFor="pf-kind">Photo type
          <select id="pf-kind" className="st-input" value={kind} onChange={(e) => setKind(e.target.value as "before" | "after")}>
            <option value="before">Before the job</option>
            <option value="after">After the job</option>
          </select>
        </label>
        <label className="st-field" htmlFor="pf-file">Picture
          <input id="pf-file" ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="st-input" disabled={busy}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
        </label>
      </div>
      {busy ? <p role="status" className="st-row st-muted"><span className="st-spin" aria-hidden="true" /> Uploading…</p> : null}
      {msg ? <p className={msg.ok ? "st-tag ok" : "st-err"} role={msg.ok ? "status" : "alert"}>{msg.text}</p> : null}
    </div>
  );
}
