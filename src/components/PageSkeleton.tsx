import "../app/prototype.css";
import { BrandLoader } from "@/components/BrandLoader";

const bar = (w: string | number, h = 14, mb = 0): React.CSSProperties => ({ width: w, height: h, marginBottom: mb });

function Body() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <span className="skel" style={bar(240, 30, 14)} />
      <span className="skel" style={bar("60%", 14, 28)} />
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 20, marginBottom: 16, background: "var(--surface)" }}>
          <span className="skel" style={bar(180, 18, 14)} />
          <span className="skel" style={bar("100%", 12, 10)} />
          <span className="skel" style={bar("80%", 12)} />
        </div>
      ))}
    </div>
  );
}

// The first time a page loads in a tab: the ServiTrust logo loader in the middle of the screen.
// Refreshes and later page changes: the skeleton. (See SeenFlag and the html[data-seen] rules in prototype.css.)
function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="sk-first"><BrandLoader /></div>
      <div className="sk-later"><div className="bl-bar" aria-hidden="true" />{children}</div>
    </>
  );
}

// With the sidebar (vendor and admin pages).
export function SidebarSkeleton() {
  return (
    <Wrap>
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
    </Wrap>
  );
}

// With a top bar only (customer pages and the fallback).
export function TopbarSkeleton() {
  return (
    <Wrap>
      <div className="dc">
        <div aria-hidden="true" style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 32px", borderBottom: "1px solid var(--line)" }}>
          <span className="skel" style={bar(130, 30)} /><span style={{ flex: 1 }} /><span className="skel" style={bar(90, 18)} /><span className="skel" style={bar(42, 42)} />
        </div>
        <div style={{ padding: "32px 40px", maxWidth: 1100, margin: "0 auto" }}><Body /></div>
      </div>
    </Wrap>
  );
}
