import "../app/prototype.css";
import { BrandLoader } from "@/components/BrandLoader";

const bar = (w: string | number, h = 14, mb = 0): React.CSSProperties => ({ width: w, height: h, marginBottom: mb });

function Body() {
  return <BrandLoader />;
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
      <div style={{ padding: "32px 40px", maxWidth: 1100, margin: "0 auto" }}><Body /></div>
    </div>
  );
}
