import Link from "next/link";

const STEPS = ["Request", "Agree a price", "Pay", "Job done"];
const arrow = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5" /><path d="M12 19l-7-7 7-7" /></svg>;

// The back link and the four-step tracker above the booking pages. now = the index of the current step (4 = all done).
export function FlowSteps({ now, back, max = 1200 }: { now?: number; back?: { href: string; label: string }; max?: number }) {
  return (
    <div data-flowbar style={{ maxWidth: max, margin: "0 auto 16px" }}>
      {back ? <Link className="backlink" href={back.href}>{arrow} {back.label}</Link> : null}
      {now !== undefined ? (
        <ol className="steps" aria-label="Booking progress" style={{ margin: "8px 0 0" }}>
          {STEPS.map((s, i) => <li key={s} className={i < now ? "done" : i === now ? "now" : ""}><span>{s}</span></li>)}
        </ol>
      ) : null}
    </div>
  );
}
