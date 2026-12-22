import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ServiTrust",
  description: "Find trusted local vendors, agree a price, and pay safely.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
