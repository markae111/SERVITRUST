import { notFound, redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";

const SECTIONS: Record<string, string> = {
  bookings: "Bookings",
  services: "My services",
  availability: "Availability",
  earnings: "Earnings",
  reviews: "Reviews",
  messages: "Messages",
  notifications: "Notifications",
};

export default async function VendorSection(props: PageProps<"/vendor/[section]">) {
  const { section } = await props.params;
  const title = SECTIONS[section];
  if (!title) notFound();
  await requireRole("vendor");
  // The approval lock: pending, rejected and suspended vendors cannot open these pages even by typing the address.
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  return (
    <VendorShell>
      <h1 className="st-title">{title}</h1>
      <div className="st-card">
        <span className="st-tag info">Next stage</span>
        <p className="st-muted">This screen is built in a later stage.</p>
      </div>
    </VendorShell>
  );
}
