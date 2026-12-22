import { LegalPage, Section } from "@/components/LegalPage";

export const metadata = { title: "Terms of use · ServiTrust" };

export default function Terms() {
  return (
    <LegalPage title="Terms of use" updated="22 December 2026">
      <Section h="1. What ServiTrust is">
        <p>ServiTrust is a marketplace in Nigeria. It helps customers find vendors who have been checked by ServiTrust, agree a price, and pay safely. ServiTrust is not the vendor and does not do the work. The agreement for the work is between the customer and the vendor.</p>
      </Section>
      <Section h="2. Accounts">
        <p>You must give true information and keep your password private. You are responsible for what happens on your account. You must be at least 18 years old.</p>
      </Section>
      <Section h="3. Vendors">
        <p>A vendor must upload a valid ID and business details. An admin checks them before the vendor appears in search. ServiTrust may refuse, send back or suspend a vendor, for example after repeated complaints or false information.</p>
      </Section>
      <Section h="4. Offers and prices">
        <p>A vendor lists a price for each service. The customer offers a price from the allowed range. The vendor can accept, suggest one different price, or decline. The price becomes agreed when one side accepts the other&apos;s price. Requests and counter offers that are not answered within 24 hours expire.</p>
      </Section>
      <Section h="5. Payment and fee">
        <p>The customer pays the agreed price plus a ServiTrust service fee (currently 10% of the agreed price). The fee is shown before payment. ServiTrust holds the money until the job is done. The vendor receives the agreed price in full.</p>
      </Section>
      <Section h="6. Finishing a job">
        <p>The vendor marks the job complete. The customer then has 24 hours to confirm or to report a problem. If the customer does nothing, the payment is released to the vendor automatically. If a problem is reported, the payment is held while ServiTrust reviews it.</p>
      </Section>
      <Section h="7. Cancellations and refunds">
        <p>Refunds are described in the Refunds and disputes page. A vendor who cancels a paid job causes a full refund to the customer, and the cancellation counts against the vendor&apos;s Trust Score.</p>
      </Section>
      <Section h="8. Fair use">
        <p>You must not use ServiTrust to cheat, harass, share false reviews, or take the deal outside ServiTrust to avoid the fee. Phone numbers, emails and links in chat are blocked until payment. ServiTrust may suspend accounts that break these rules.</p>
      </Section>
      <Section h="9. Reviews and Trust Score">
        <p>Only customers who completed a booking can review it. The Trust Score is worked out from recorded activity: reviews, completed jobs, on-time arrivals, quick replies and agreed jobs kept. ServiTrust may remove reviews that break these terms.</p>
      </Section>
      <Section h="10. Limits of responsibility">
        <p>ServiTrust checks vendors and protects payments, but cannot promise the quality of any job. To the extent the law allows, ServiTrust is not responsible for loss caused by a vendor or customer. Nothing here limits rights that the law does not allow to be limited.</p>
      </Section>
      <Section h="11. Changes and law">
        <p>ServiTrust may update these terms and will say so on this page. These terms are governed by the laws of the Federal Republic of Nigeria.</p>
      </Section>
      <Section h="12. Contact">
        <p>Questions: [add your support email here].</p>
      </Section>
    </LegalPage>
  );
}
