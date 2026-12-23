"use client";
import { useRouter } from "next/navigation";

export function WorkHistoryPicker({ value, options }: { value: string; options: { v: string; t: string }[] }) {
  const router = useRouter();
  return (
    <label className="m">Vendor
      <select className="i" value={value} onChange={(e) => router.push(`/admin/vendors?wh=${e.target.value}`, { scroll: false })}>
        {options.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  );
}
