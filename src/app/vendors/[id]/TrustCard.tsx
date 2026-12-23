import type { Trust } from "@/components/TrustBadge";

// The Trust Score card from the signed-in vendor page in the UI: score ring, label, five measure tiles and the explainer.
export function TrustCard({ trust, measures }: { trust: Trust; measures: [string, number | null][] }) {
  void measures;
  const fin = trust?.finished_jobs ?? 0;
  const isNew = !trust || trust.score == null;
  const score = isNew ? null : trust!.score!;
  const pct = (x: number | null | undefined) => (x == null ? null : Math.round(x));
  const count = (x: number | null | undefined) => (x == null ? "Not enough jobs yet" : `${Math.round((x / 100) * fin)} of ${fin}`);
  const tiles: { l: string; big: string; sub: string; w: number }[] = [
    { l: "Customer satisfaction", big: trust?.avg_rating != null ? trust.avg_rating.toFixed(1) : "–", sub: trust?.avg_rating != null ? `out of 5 · ${trust.review_count} review${trust.review_count === 1 ? "" : "s"}` : "No reviews yet", w: trust?.avg_rating != null ? Math.round((trust.avg_rating / 5) * 100) : 0 },
    { l: "Booking completion", big: pct(trust?.completion_percent) != null ? `${pct(trust?.completion_percent)}%` : "–", sub: `${count(trust?.completion_percent)} bookings`.replace("Not enough jobs yet bookings", "Not enough jobs yet"), w: pct(trust?.completion_percent) ?? 0 },
    { l: "On-time arrivals", big: pct(trust?.on_time_percent) != null ? `${pct(trust?.on_time_percent)}%` : "–", sub: `${count(trust?.on_time_percent)} jobs`.replace("Not enough jobs yet jobs", "Not enough jobs yet"), w: pct(trust?.on_time_percent) ?? 0 },
    { l: "Response rate", big: pct(trust?.response_percent) != null ? `${pct(trust?.response_percent)}%` : "–", sub: pct(trust?.response_percent) != null ? "replies within 2 hours" : "Not enough jobs yet", w: pct(trust?.response_percent) ?? 0 },
    { l: "Not cancelled by vendor", big: pct(trust?.not_cancelled_percent) != null ? `${pct(trust?.not_cancelled_percent)}%` : "–", sub: `${count(trust?.not_cancelled_percent)} jobs`.replace("Not enough jobs yet jobs", "Not enough jobs yet"), w: pct(trust?.not_cancelled_percent) ?? 0 },
  ];
  const dash = score == null ? "0 327" : `${((score / 100) * 327).toFixed(1)} 327`;
  return (
    <div className="c g" style={{ gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
        <div style={{ position: "relative", width: 132, height: 132, flex: "none" }}>
          <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true"><circle cx="66" cy="66" r="52" fill="none" stroke="var(--sand-200)" strokeWidth="12" /><circle cx="66" cy="66" r="52" fill="none" stroke="var(--success-500)" strokeWidth="12" strokeLinecap="round" strokeDasharray={dash} transform="rotate(-90 66 66)" /></svg>
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}><div style={{ fontSize: 30, fontWeight: 800, lineHeight: 1, color: "var(--ink-900)" }}>{score == null ? "New" : `${score}%`}</div></div>
        </div>
        <div style={{ minWidth: 200, flex: 1 }}>
          <h2 className="h2" style={{ margin: "0 0 6px" }}>Trust Score</h2>
          <span className="t t-ok">{score == null ? "New" : trust!.label}</span>
          <p className="m" style={{ margin: "8px 0 0", whiteSpace: "normal" }}>{score == null ? "Not enough finished jobs yet." : `Built from ${fin} finished job${fin === 1 ? "" : "s"} on ServiTrust.`} Five measures of how reliable this vendor is.</p>
        </div>
      </div>
      {score == null ? null : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(128px,1fr))", gap: 10 }}>
          {tiles.map((m) => (
            <div key={m.l} style={{ background: "var(--bg-page)", border: "1px solid var(--sand-200)", borderRadius: 12, padding: 12 }} role="group" aria-label={`${m.l}: ${m.big}, ${m.sub}`}>
              <div style={{ fontSize: 13, color: "var(--ink-600)" }}>{m.l}</div>
              <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.2, color: "var(--ink-900)", margin: "2px 0" }}>{m.big}</div>
              <div style={{ fontSize: 12, color: "var(--ink-600)", margin: "0 0 8px" }}>{m.sub}</div>
              <div style={{ height: 6, borderRadius: 3, background: "var(--sand-200)", overflow: "hidden" }} aria-hidden="true"><div style={{ height: 6, borderRadius: 3, background: "var(--success-500)", width: `${m.w}%` }} /></div>
            </div>
          ))}
        </div>
      )}
      <details className="f"><summary>How this is calculated</summary>
        <ul className="m" style={{ margin: "8px 0 0", paddingLeft: 20, lineHeight: 1.7, fontSize: 14, whiteSpace: "normal" }}>
          <li>Customer satisfaction counts for 30 points, booking completion for 20, on-time arrivals for 20, response rate for 15 and jobs not cancelled by the vendor for 15.</li>
          <li>The score uses only jobs recorded on ServiTrust. Vendors with fewer than 3 finished jobs show as New, with no score.</li>
          <li>Warranty terms, proof photos and complaint outcomes are shown in the vendor&apos;s work history and warranty details, not in the score.</li>
        </ul>
      </details>
    </div>
  );
}
