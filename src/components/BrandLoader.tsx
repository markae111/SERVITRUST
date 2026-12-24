import "../app/prototype.css";

// The loading animation: a gliding bar along the top and the ServiTrust mark inside a spinning ring.
// It fades in after a moment, so a page that loads quickly never flashes it.
export function BrandLoader({ label = "Loading" }: { label?: string }) {
  return (
    <>
      <div className="bl-bar" aria-hidden="true" />
      <div className="bl-wrap" role="status" aria-live="polite" aria-busy="true">
        <div className="bl-box">
          <div className="bl-logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-mark.png" alt="" />
          </div>
          <div className="bl-text">{label}<span className="bl-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></div>
        </div>
      </div>
    </>
  );
}
