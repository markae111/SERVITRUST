import Link from "next/link";
import { priceLabel, statusInfo, when, type Booking } from "@/lib/bookings";

export function BookingList({ rows, role, base, empty }: { rows: Booking[]; role: "customer" | "vendor"; base: string; empty: React.ReactNode }) {
  if (rows.length === 0) return <>{empty}</>;
  return (
    <div className="st-stack">
      {rows.map((b) => {
        const info = statusInfo(b, role);
        return (
          <Link key={b.id} href={`${base}/${b.id}`} className="st-card st-stack" style={{ gap: 6, textDecoration: "none", color: "inherit" }}>
            <div className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <h2 className="st-h3">{b.service_name} · #{b.id}</h2>
              <span className={`st-tag ${info.tone}`}>{info.label}</span>
            </div>
            <p className="st-muted">{when(b.scheduled_for)} · {priceLabel(b)}</p>
          </Link>
        );
      })}
    </div>
  );
}
