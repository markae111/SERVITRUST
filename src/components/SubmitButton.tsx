"use client";

import { useKeptStatus } from "@/components/KeepForm";

// A submit button that shows a spinner, says what it is doing, and cannot be pressed twice.
export function SubmitButton({
  children,
  pendingLabel,
  className = "st-btn st-primary",
}: {
  children: React.ReactNode;
  pendingLabel: string;
  className?: string;
}) {
  const { pending } = useKeptStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? (
        <>
          <span className="st-spin" aria-hidden="true" />
          <span role="status">{pendingLabel}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
