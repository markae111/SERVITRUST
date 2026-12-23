import "../app/prototype.css";

const bar = (w: string | number, h = 14, mb = 0): React.CSSProperties => ({ width: w, height: h, marginBottom: mb });

// Grey placeholder blocks shown straight away while a page's data loads.
function Body({ stats = 4 }: { stats?: number }) {
  return (
    <div role="status" aria-label="Loading" aria-busy="true">
      <span className="skel" style={bar("38%", 28, 22)} />
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(stats, 4)},minmax(0,1fr))`, gap: 16, marginBottom: 22 }}>
        {Array.from({ length: stats }, (_, i) => (
          <div key={i} className="c"><span className="skel" style={bar("55%", 12, 12)} /><span className="skel" style={bar("40%", 26)} /></div>
        ))}
      </div>
      <div className="c">
        <span className="skel" style={bar("30%", 18, 18)} />
        {[0, 1, 2, 3].map((i) => <span key={i} className="skel" style={bar("100%", 38, 10)} />)}
      </div>
    </div>
  );
}

// With the sidebar (vendor and admin pages).
export function SidebarSkeleton() {
  return (
    <div className="dc">
      <div className="d">
        <div className="sb" aria-hidden="true">
          <span className="skel" style={{ ...bar(150, 34, 22), opacity: 0.25 }} />
          <span className="skel" style={{ ...bar("100%", 40, 14), opacity: 0.2 }} />
          {Array.from({ length: 8 }, (_, i) => <span key={i} className="skel" style={{ ...bar("100%", 30, 10), opacity: 0.18 }} />)}
        </div>
        <div style={{ flex: 1, padding: "32px 40px" }}><Body /></div>
      </div>
    </div>
  );
}

// With a top bar only (customer pages).
export function TopbarSkeleton() {
  return (
    <div className="dc">
      <div aria-hidden="true" style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 32px", borderBottom: "1px solid var(--line)" }}>
        <span className="skel" style={bar(130, 30)} /><span style={{ flex: 1 }} /><span className="skel" style={bar(90, 18)} /><span className="skel" style={bar(36, 36)} />
      </div>
      <div style={{ padding: "32px 40px", maxWidth: 1100, margin: "0 auto" }}><Body stats={3} /></div>
    </div>
  );
}
