import { LegalPage, Section } from "@/components/LegalPage";

export const metadata = { title: "Cookie policy · ServiTrust" };

export default function Cookies() {
  return (
    <LegalPage title="Cookie policy" updated="22 December 2026">
      <Section h="What cookies we use">
        <p>ServiTrust uses only the cookies it needs to work. These keep you signed in and keep your account safe. We do not use advertising cookies.</p>
      </Section>
      <Section h="Third parties">
        <p>When you pay, our payment provider (Flutterwave) may set its own cookies on its payment page. Their policy applies there.</p>
      </Section>
      <Section h="Your choices">
        <p>You can clear cookies in your browser at any time. If you block them, you will not be able to stay signed in.</p>
      </Section>
    </LegalPage>
  );
}
