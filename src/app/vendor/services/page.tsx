import { VendorShell } from "@/components/VendorShell";
import { createClient } from "@/lib/supabase/server";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { redirect } from "next/navigation";
import { ServiceForm, ServiceRow } from "./ServiceForm";

export const metadata = { title: "My services · ServiTrust" };

export default async function ServicesPage() {
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vendor_services")
    .select("id, name, starting_price, warranty_days, included")
    .eq("vendor_id", s.id)
    .order("name");
  const services = data ?? [];
  return (
    <VendorShell>
      <h1 className="st-title">My services</h1>
      <p className="st-muted">List each job you do with your top price. Customers see it and can offer from 50% of it up to that price. A warranty builds trust and raises your Trust Score.</p>
      {error ? <div className="st-banner err" role="alert"><b>Could not load your services</b>Check your internet connection and refresh the page.</div> : null}
      {services.length === 0 && !error ? (
        <div className="st-banner info" role="status"><b>No services yet</b>Add your first service below. Customers cannot book you until you have at least one.</div>
      ) : null}
      <div className="st-stack">
        {services.map((sv) => <ServiceRow key={sv.id} service={{ ...sv, included: sv.included ?? null }} />)}
      </div>
      <div className="st-card st-stack">
        <h2 className="st-h3">Add a service</h2>
        <ServiceForm />
      </div>
    </VendorShell>
  );
}
