import { LegalPage, Section } from "@/components/LegalPage";

export const metadata = { title: "Privacy policy · ServiTrust" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy" updated="22 December 2026">
      <Section h="What we collect">
        <ul>
          <li>Your name, email address, phone number and password (the password is stored in a protected form, never as plain text).</li>
          <li>For vendors: business details, a photo of your ID, your display picture and your bank account details.</li>
          <li>Your bookings, offers, chat messages, job photos, reviews and reports.</li>
          <li>Payment records. Card details go to our payment provider and are not stored by ServiTrust.</li>
        </ul>
      </Section>
      <Section h="Why we use it">
        <p>To run your account, match customers with vendors, hold and release payments, check vendors, settle disputes, keep the platform safe, and meet legal duties.</p>
      </Section>
      <Section h="Who sees it">
        <ul>
          <li>Vendors see what they need to do the job, such as the address and description. Contact details are hidden in chat until payment.</li>
          <li>The public sees a vendor&apos;s business name, picture, services, prices, hours, Trust Score and reviews. The vendor&apos;s ID and bank details are never public.</li>
          <li>ServiTrust admins see account, booking and evidence details when needed to review vendors, payments and disputes.</li>
          <li>Our service providers process data for us: Supabase (database and sign-in), Flutterwave (payments) and our web host. We do not sell your data.</li>
        </ul>
      </Section>
      <Section h="How long we keep it">
        <p>Account data is kept while your account is open. Payment and booking records are kept for as long as the law and our accounting duties require, even after an account is closed.</p>
      </Section>
      <Section h="Your rights">
        <p>Under the Nigeria Data Protection Act you can ask to see, correct or delete your data, and to object to some uses. Some records must be kept by law. To make a request, contact us below.</p>
      </Section>
      <Section h="Security">
        <p>Data is protected with access rules in the database, private storage for ID documents and job photos, and server-side checks on all payments. No system is perfectly secure, so tell us at once if you think your account was misused.</p>
      </Section>
      <Section h="Contact">
        <p>[add your support email and business address here].</p>
      </Section>
    </LegalPage>
  );
}
