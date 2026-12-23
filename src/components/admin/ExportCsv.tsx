"use client";

export function ExportCsv({ rows }: { rows: string[][] }) {
  return (
    <button type="button" className="o" onClick={() => {
      const head = ["When", "Admin", "Action", "Target", "Reason"];
      const esc = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
      const csv = [head, ...rows].map((r) => r.map(esc).join(",")).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a.download = "servitrust-audit-log.csv";
      a.click();
      URL.revokeObjectURL(a.href);
    }}>Export CSV</button>
  );
}
