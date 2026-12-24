"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { answerCounter, sendMessage, vendorAccept, vendorCounter, vendorDecline, withdrawRequest, type BookingState } from "./actions";
import { KeepForm, useKeptStatus } from "@/components/KeepForm";

const gWithdraw = guard<BookingState>(withdrawRequest);
const gAnswer = guard<BookingState>(answerCounter);
const gAccept = guard<BookingState>(vendorAccept);
const gCounter = guard<BookingState>(vendorCounter);
const gDecline = guard<BookingState>(vendorDecline);
const gMessage = guard<BookingState>(sendMessage);

const Done = ({ text }: { text?: string }) => (text ? <div className="st-banner ok" role="status"><b>Done</b>{text}</div> : null);

// A button that says what it is doing and can only be pressed once at a time.
function Choice({ value, label, pendingLabel, className }: { value: string; label: string; pendingLabel: string; className: string }) {
  const { pending, data } = useKeptStatus();
  const mine = pending && data?.get("decision") === value;
  return (
    <button type="submit" name="decision" value={value} className={className} disabled={pending} aria-busy={mine}>
      {mine ? (<><span className="st-spin" aria-hidden="true" /><span role="status">{pendingLabel}</span></>) : label}
    </button>
  );
}

export function CustomerActions({ id, status, expired }: { id: number; status: string; expired: boolean }) {
  const [w, withdraw, withdrawPending] = useActionState<BookingState, FormData>(gWithdraw, {});
  const [a, answer, answerPending] = useActionState<BookingState, FormData>(gAnswer, {});
  if (expired) return null;
  if (status === "requested") {
    return (
      <KeepForm action={withdraw} pending={withdrawPending} className="st-stack" style={{ gap: 8 }}>
        <input type="hidden" name="booking_id" value={id} />
        <Done text={w.done} />
        <FormError error={w.error} network={w.network} title="Could not withdraw" />
        <SubmitButton pendingLabel="Withdrawing…" className="st-btn st-outline">Withdraw this request</SubmitButton>
      </KeepForm>
    );
  }
  if (status === "quoted") {
    return (
      <KeepForm action={answer} pending={answerPending} className="st-stack" style={{ gap: 8 }}>
        <input type="hidden" name="booking_id" value={id} />
        <Done text={a.done} />
        <FormError error={a.error} network={a.network} title="Could not save your answer" />
        <div className="st-row" style={{ flexWrap: "wrap" }}>
          <Choice value="accept" label="Accept this price" pendingLabel="Accepting…" className="st-btn st-primary" />
          <Choice value="decline" label="Decline" pendingLabel="Declining…" className="st-btn st-outline" />
        </div>
      </KeepForm>
    );
  }
  return null;
}

export function VendorActions({ id, offer, expired }: { id: number; offer: number; expired: boolean }) {
  const [a, accept, acceptPending] = useActionState<BookingState, FormData>(gAccept, {});
  const [c, counter, counterPending] = useActionState<BookingState, FormData>(gCounter, {});
  const [d, decline, declinePending] = useActionState<BookingState, FormData>(gDecline, {});
  if (expired) return null;
  return (
    <div className="st-stack">
      <KeepForm action={accept} pending={acceptPending} className="st-stack" style={{ gap: 8 }}>
        <input type="hidden" name="booking_id" value={id} />
        <Done text={a.done} />
        <FormError error={a.error} network={a.network} title="Could not accept" />
        <SubmitButton pendingLabel="Accepting…" className="st-btn st-primary">Accept ₦{offer.toLocaleString("en-NG")}</SubmitButton>
      </KeepForm>

      <details className="st-card">
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>Suggest a different price (one time only)</summary>
        <KeepForm action={counter} pending={counterPending} className="st-stack" style={{ marginTop: 12 }}>
          <input type="hidden" name="booking_id" value={id} />
          <Done text={c.done} />
          <FormError error={c.error} network={c.network} title="Not sent" />
          <label className="st-field" htmlFor="c-price">Your price (₦)
            <input id="c-price" name="price" inputMode="numeric" className="st-input" defaultValue={c.fields?.price ?? ""} placeholder="10000" required />
            {c.fieldErrors?.price ? <span className="st-err" role="alert">{c.fieldErrors.price}</span> : null}
          </label>
          <label className="st-field" htmlFor="c-note">Note to the customer (optional)
            <textarea id="c-note" name="note" className="st-input" defaultValue={c.fields?.note ?? ""} placeholder="The parts cost more than expected" />
          </label>
          <p className="st-muted">You can counter only once. The customer then accepts or declines.</p>
          <SubmitButton pendingLabel="Sending…" className="st-btn st-outline">Send counter offer</SubmitButton>
        </KeepForm>
      </details>

      <details className="st-card">
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>Decline this request</summary>
        <KeepForm action={decline} pending={declinePending} className="st-stack" style={{ marginTop: 12 }}>
          <input type="hidden" name="booking_id" value={id} />
          <Done text={d.done} />
          <FormError error={d.error} network={d.network} title="Could not decline" />
          <label className="st-field" htmlFor="d-reason">Reason (optional)
            <input id="d-reason" name="reason" className="st-input" defaultValue={d.fields?.reason ?? ""} placeholder="I am fully booked that day" />
          </label>
          <SubmitButton pendingLabel="Declining…" className="st-btn st-danger">Decline request</SubmitButton>
        </KeepForm>
      </details>
    </div>
  );
}

export function ChatBox({ id, role }: { id: number; role: "customer" | "vendor" }) {
  const [s, send, sendPending] = useActionState<BookingState, FormData>(gMessage, {});
  return (
    <KeepForm action={send} pending={sendPending} className="st-stack" style={{ gap: 8 }}>
      <input type="hidden" name="booking_id" value={id} />
      <input type="hidden" name="role" value={role} />
      <FormError error={s.error} network={s.network} title="Message not sent" />
      <label className="st-field" htmlFor="chat-body">Message
        <textarea id="chat-body" name="body" className="st-input" defaultValue={s.fields?.body ?? ""} placeholder="Write a message…" required />
        {s.fieldErrors?.body ? <span className="st-err" role="alert">{s.fieldErrors.body}</span> : null}
      </label>
      <p className="st-help">Phone numbers, emails and links can be shared after payment.</p>
      <SubmitButton pendingLabel="Sending…" className="st-btn st-primary">Send message</SubmitButton>
    </KeepForm>
  );
}
