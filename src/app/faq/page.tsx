import { customersOnly } from "@/lib/session";
import "../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { Faq } from "./Faq";

export const metadata = { title: "FAQs · ServiTrust" };

const GROUPS = [
  { title: "Booking and payments", items: [
    { q: "How does booking work?", a: "Find a vendor, choose one of the services they list, describe the job, add your address and a day and time, and send your offer. The vendor can accept it, suggest one new price, or decline. If they suggest a price you can accept or decline it. Once you agree, you pay and the job goes ahead." },
    { q: "How is the price decided?", a: "Each vendor lists a price for each service. You can offer from 50% of that price up to the full price. The vendor can accept, suggest one different price, or decline. You only pay once you agree, and a 10% service fee is added at checkout." },
    { q: "How does payment work?", a: "You pay the agreed price plus the fee to ServiTrust. We hold the money until the job is done. When the vendor marks the job complete, you have 24 hours to confirm it or report a problem. If you do neither, the money is released to the vendor automatically." },
    { q: "Can I cancel a booking?", a: "You can withdraw a request for free until the vendor replies. For a booked job, see our Refunds and disputes page." },
  ] },
  { title: "Vendors", items: [
    { q: "How are vendors verified?", a: "Vendors upload an ID and, where it applies, a licence. An admin reviews these before the vendor appears in search." },
    { q: "How do I become a vendor?", a: "Choose the vendor option when you sign up, add your business details and documents, and wait for approval. Once approved you can list services, set your hours and receive bookings." },
    { q: "When do vendors get paid?", a: "After the customer confirms the job, or 24 hours after the vendor marks it complete. Payouts go to the bank account the vendor has saved on ServiTrust." },
  ] },
  { title: "Safety and problems", items: [
    { q: "What if something goes wrong with a job?", a: "After the vendor marks the job complete, you have 24 hours to report a problem. The payment stays on hold while an admin reviews it and decides on a refund or a payment to the vendor." },
    { q: "Is there a warranty?", a: "Many services come with a warranty period set by the vendor. If the same problem comes back during that period, you can open a warranty claim from the booking." },
    { q: "Is ServiTrust safe?", a: "Vendors are verified, payments are held until the job is done, and only customers who finished a booking can leave a review." },
  ] },
  { title: "Your account", items: [
    { q: "Where does ServiTrust work?", a: "For now we cover Benin City in Edo State, plus selected areas of Lagos." },
    { q: "How do I reset my password?", a: "On the log in page choose Forgot password. We email you a link to choose a new password." },
  ] },
];

export default async function FaqPage() {
  await customersOnly();
  return (
    <ProtoShell>
      <div className="w"><Faq groups={GROUPS} /></div>
    </ProtoShell>
  );
}
