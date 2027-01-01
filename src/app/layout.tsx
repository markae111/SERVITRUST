import type { Metadata } from "next";
import "./globals.css";
import { SeenFlag } from "@/components/SeenFlag";

export const metadata: Metadata = {
  title: "ServiTrust",
  description: "Find trusted local vendors, agree a price, and pay safely.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('st-seen'))document.documentElement.setAttribute('data-seen','1')}catch(e){}" }} />
      </head>
      <body>
        <SeenFlag />
        {children}
      </body>
    </html>
  );
}
