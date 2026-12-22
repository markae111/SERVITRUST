import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { CUSTOMER_NAV } from "@/lib/nav";
import { naira } from "@/lib/format";
import { paymentMode } from "@/lib/payments";
import { SimulatedCheckout } from "./SimulatedCheckout";

export const metadata = { title: "Test payment · ServiTrust" };

export default async function SimulatedPay(props: PageProps<"/customer/bookings/[id]/pay">) {
  const { id: raw } = await props.params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const s = await requireRole("customer");
  if (paymentMode() !== "simulated") redirect(`/customer/bookings/${id}`);
  const supabase = await createClient();
  const { data: b } = await supabase.from("bookings").select("id, service_name, agreed_price, fee, status").eq("id", id).eq("customer_id", s.id).maybeSingle();
  if (!b) notFound();
  if (b.status !== "agreed") redirect(`/customer/bookings/${id}`);
  const total = (b.agreed_price ?? 0) + (b.fee ?? 0);
  return (
    <AppShell title="Customer" name={s.fullName} items={CUSTOMER_NAV}>
      <p><Link href={`/customer/bookings/${id}`}>← Back to the booking</Link></p>
      <h1 className="st-title">Test payment</h1>
      <div className="st-banner warn" role="note"><b>This is a practice checkout</b>No real money moves. It stands in for Flutterwave while the site is being built.</div>
      <div className="st-card st-stack">
        <h2 className="st-h3">{b.service_name} · #{b.id}</h2>
        <table className="st-table">
          <tbody>
            <tr><td>Agreed price</td><td>{naira(b.agreed_price)}</td></tr>
            <tr><td>ServiTrust fee</td><td>{naira(b.fee)}</td></tr>
            <tr><td><b>You pay</b></td><td><b>{naira(total)}</b></td></tr>
          </tbody>
        </table>
        <SimulatedCheckout id={b.id} total={total} />
      </div>
    </AppShell>
  );
}
