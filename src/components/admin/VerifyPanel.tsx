"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActResult } from "./DataTable";

const CHECKS = ["Name on the ID matches the business owner", "Licence is valid", "Service area is in Benin City or Lagos", "Phone number confirmed"];
type Doc = { kind: string; url: string; isImage: boolean };

// The detail panel of the verification queue: documents, checklist, notes and the three decisions.
export function VerifyPanel({ vendor, docs, onAct }: { vendor: { id: string; name: string; category: string; area: string }; docs: Doc[]; onAct: (act: string, ids: string[], reason: string) => Promise<ActResult> }) {
  const router = useRouter();
  const [chk, setChk] = useState<boolean[]>([false, false, false, false]);
  const [err, setErr] = useState(false);
  const [notes, setNotes] = useState("");
  const [modal, setModal] = useState<"info" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [toast, setToast] = useState("");
  const [pending, start] = useTransition();
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); };
  const id = docs.find((d) => d.kind === "id"), lic = docs.find((d) => d.kind === "business_registration");

  function go(act: string, why: string) {
    start(async () => {
      const r = await onAct(act, [vendor.id], why);
      setModal(null);
      say(r.error ?? r.ok ?? "Done.");
      if (!r.error) router.replace("/admin/verification");
      router.refresh();
    });
  }
  const shot = (d: Doc | undefined, label: string) => d
    ? (d.isImage
      // eslint-disable-next-line @next/next/no-img-element
      ? <a href={d.url} target="_blank" rel="noreferrer" className="ph ph-service" style={{ display: "block", overflow: "hidden", padding: 0 }}><img src={d.url} alt={label} style={{ width: "100%", height: "100%", objectFit: "cover" }} /></a>
      : <a href={d.url} target="_blank" rel="noreferrer" className="ph ph-service">{label} (open file)</a>)
    : <div className="ph ph-service">{label} not uploaded</div>;

  return (
    <div className="c g">
      <h2 className="h2">{vendor.name}</h2>
      <p className="m">{vendor.category} · Service area: {vendor.area}</p>
      <div className="r">
        {id ? <a className="o" href={id.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>View ID</a> : <span className="m">No ID uploaded</span>}
        {lic ? <a className="o" href={lic.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>View licence</a> : <span className="m">No licence uploaded</span>}
      </div>
      <div className="g">{shot(id, "ID document")}{shot(lic, "Licence")}</div>
      <fieldset>
        <legend className="m">Checklist</legend>
        {CHECKS.map((l, i) => <label key={l} className="m"><input type="checkbox" checked={chk[i]} onChange={() => { setChk((c) => c.map((x, j) => (j === i ? !x : x))); setErr(false); }} /> {l}</label>)}
      </fieldset>
      {err ? <div className="banner warn" role="alert"><div><b>Checklist is not complete</b>Tick every item before approving, or request more information.</div></div> : null}
      <label className="m">Admin notes<textarea className="i" rows={3} placeholder="Visible to admins only" value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="r">
        <button type="button" className="b p" disabled={pending} onClick={() => { if (!chk.every(Boolean)) { setErr(true); return; } go("vendor_approve", notes.trim()); }}>Approve</button>
        <button type="button" className="o" onClick={() => { setModal("info"); setReason(""); setTried(false); }}>Request more info</button>
        <button type="button" className="o" onClick={() => { setModal("reject"); setReason(""); setTried(false); }}>Reject</button>
      </div>
      {modal ? (
        <div className="modal-back" onClick={() => setModal(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mt" onClick={(e) => e.stopPropagation()}>
            <h2 id="mt">{modal === "reject" ? `Reject ${vendor.name}?` : `Request more information from ${vendor.name}`}</h2>
            <p>{modal === "reject" ? "The vendor is told the reason and can apply again with corrected documents." : "The vendor gets a notification with your message and can upload again."}</p>
            <label className="m">Reason (required, saved in the audit log)
              <textarea className={`i${tried && !reason.trim() ? " bad" : ""}`} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            {tried && !reason.trim() ? <p className="field-err" role="alert">Enter a reason so this action can be audited.</p> : null}
            <div className="r">
              <button type="button" className="o" onClick={() => setModal(null)}>Cancel</button>
              <button type="button" className="b btn-danger" disabled={pending} onClick={() => { if (!reason.trim()) { setTried(true); return; } go(modal === "reject" ? "vendor_reject" : "vendor_info", reason.trim()); }}>{modal === "reject" ? "Reject application" : "Send request"}</button>
            </div>
          </div>
        </div>
      ) : null}
      {toast ? <div role="status" className="toast">{toast}</div> : null}
    </div>
  );
}
