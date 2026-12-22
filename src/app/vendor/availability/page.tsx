import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { createClient } from "@/lib/supabase/server";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { hhmm } from "@/lib/format";
import { AvailabilityForm, type Hours } from "./AvailabilityForm";

export const metadata = { title: "Availability · ServiTrust" };

export default async function AvailabilityPage() {
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  const supabase = await createClient();
  const { data, error } = await supabase.from("vendor_hours").select("weekday, opens, closes").eq("vendor_id", s.id);
  const initial: Hours = {};
  for (const r of data ?? []) if (r.opens && r.closes) initial[r.weekday] = { opens: hhmm(r.opens), closes: hhmm(r.closes) };
  return (
    <VendorShell>
      <h1 className="st-title">Availability</h1>
      <p className="st-muted">Tick the days you work and set your hours. Customers see these on your profile and can only ask for times when you are open.</p>
      {error ? <div className="st-banner err" role="alert"><b>Could not load your hours</b>Check your internet connection and refresh the page.</div> : null}
      <AvailabilityForm initial={initial} />
    </VendorShell>
  );
}
