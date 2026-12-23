"use client";
// Saves the page as a PDF through the browser's print window.
export function PrintButton({ label }: { label: string }) {
  return <button type="button" className="o" onClick={() => window.print()}>{label}</button>;
}
