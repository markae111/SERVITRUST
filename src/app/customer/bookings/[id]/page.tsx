import { redirect } from "next/navigation";

// Old links and payment returns land here and are sent to the right screen.
export default async function BookingRedirect(props: PageProps<"/customer/bookings/[id]">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const pay = Array.isArray(sp.pay) ? sp.pay[0] : sp.pay;
  if (pay === "paid" || pay === "already_processed") redirect(`/customer/bookings/${id}/receipt`);
  if (pay) redirect(`/customer/bookings/${id}/failed?why=${encodeURIComponent(pay)}`);
  redirect(`/customer/bookings?b=${id}`);
}
