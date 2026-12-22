import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { statusInfo, when, type Booking } from "@/lib/bookings";

type Msg = { id: string; sender_id: string | null; kind: string; body: string | null; amount: number | null; created_at: string };

// The booking summary and its history. The action buttons are passed in as children.
export async function BookingView({ b, role, userId, title, children }: {
  b: Booking; role: "customer" | "vendor"; userId: string; title: string; children?: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data } = await supabase.from("messages").select("id, sender_id, kind, body, amount, created_at").eq("booking_id", b.id).order("created_at");
  const msgs = (data ?? []) as Msg[];
  const info = statusInfo(b, role);
  const other = role === "customer" ? "Vendor" : "Customer";
  const who = (m: Msg) => (m.sender_id === null ? "ServiTrust" : m.sender_id === userId ? "You" : other);
  const fee = b.fee ?? 0;
  return (
    <>
      <h1 className="st-title">{title}</h1>
      <div className="st-card st-stack">
        <div className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <h2 className="st-h3">{b.service_name} · #{b.id}</h2>
          <span className={`st-tag ${info.tone}`}>{info.label}</span>
        </div>
        {info.help ? <p className="st-muted">{info.help}</p> : null}
        {b.decline_reason ? <p><b>Reason:</b> {b.decline_reason}</p> : null}
        <table className="st-table">
          <tbody>
            <tr><td>When</td><td>{when(b.scheduled_for)}</td></tr>
            <tr><td>Address</td><td>{b.address}</td></tr>
            <tr><td>Job</td><td>{b.description}</td></tr>
            <tr><td>{role === "customer" ? "Your offer" : "Customer's offer"}</td><td>{naira(b.offer)}</td></tr>
            {b.quote ? <tr><td>{role === "customer" ? "Vendor's counter offer" : "Your counter offer"}</td><td>{naira(b.quote)}{b.quote_note ? ` · ${b.quote_note}` : ""}</td></tr> : null}
            {b.agreed_price ? <tr><td>Agreed price</td><td><b>{naira(b.agreed_price)}</b></td></tr> : null}
            {b.agreed_price && role === "vendor" ? <tr><td>You receive</td><td><b>{naira(b.agreed_price)}</b> (the customer pays the ServiTrust fee on top)</td></tr> : null}
            {b.agreed_price && role === "customer" ? <tr><td>ServiTrust fee</td><td>{naira(fee)}</td></tr> : null}
            {b.agreed_price && role === "customer" ? <tr><td>You pay in total</td><td><b>{naira(b.agreed_price + fee)}</b></td></tr> : null}
          </tbody>
        </table>
      </div>
      {children}
      <div className="st-card st-stack">
        <h2 className="st-h3">History</h2>
        {msgs.length === 0 ? <p className="st-muted">Nothing yet.</p> : null}
        {msgs.map((m) => (
          <div key={m.id} className="st-stack" style={{ gap: 2, paddingBottom: 10, borderBottom: "1px solid var(--line)" }}>
            <span className="st-muted"><b>{who(m)}</b> · {when(m.created_at)}</span>
            <span>
              {m.kind === "offer" ? `Offer of ${naira(m.amount)}. ` : m.kind === "counter" ? `Counter offer of ${naira(m.amount)}. ` : ""}
              {m.body}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
