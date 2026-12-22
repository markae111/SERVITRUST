import { LegalPage, Section } from "@/components/LegalPage";

export const metadata = { title: "Refunds and disputes · ServiTrust" };

export default function Refunds() {
  return (
    <LegalPage title="Refunds and disputes" updated="22 December 2026">
      <Section h="Before you pay">
        <p>Nothing is charged until you and the vendor agree a price and you press Pay. You can withdraw a request before the vendor replies.</p>
      </Section>
      <Section h="If the vendor cancels">
        <p>If a vendor cancels a paid job, you are refunded in full (the price and the ServiTrust fee).</p>
      </Section>
      <Section h="If you are not happy with the job">
        <p>Do not confirm the job. Press Report a problem within 24 hours of the vendor marking it complete. The payment is held while ServiTrust looks at both sides, the chat and the photos. ServiTrust then decides either to refund you or to pay the vendor, and records the reason. The decision is final within ServiTrust, and does not stop you using other legal rights.</p>
      </Section>
      <Section h="If you do nothing">
        <p>If you do not confirm or report a problem within 24 hours, the payment is released to the vendor automatically.</p>
      </Section>
      <Section h="Warranty">
        <p>Some services come with a warranty period shown on the vendor&apos;s page. During the warranty you can open a claim if the problem comes back. The vendor has 3 days to respond and fix it. If you say it is still not fixed, ServiTrust reviews the claim.</p>
      </Section>
      <Section h="How refunds are paid">
        <p>Refunds go back to the way you paid. Timing depends on your bank or card provider.</p>
      </Section>
      <Section h="Failed or double payments">
        <p>If you were charged but the booking did not show as paid, or you were charged twice, contact ServiTrust with your booking number. We check every payment and refund extra charges.</p>
      </Section>
    </LegalPage>
  );
}
