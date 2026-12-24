"use client";

import { createContext, startTransition, useContext, useState, type FormHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";

// React clears a form's fields after a server action finishes, even when the action failed.
// This form runs the action itself on submit, so nothing is cleared: text, passwords,
// ticked boxes and chosen files all stay exactly as the person left them.
type Status = { pending: boolean; data: FormData | null };
const StatusCtx = createContext<Status>({ pending: false, data: null });
// Like useFormStatus, but also works inside a KeepForm. "data" is what was sent, so a button can tell which one was pressed.
export function useKeptStatus(): Status {
  const native = useFormStatus();
  const kept = useContext(StatusCtx);
  return native.pending ? { pending: true, data: native.data } : kept;
}

type Props = Omit<FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  action: (payload: FormData) => void;
  pending?: boolean;
};

export function KeepForm({ action, pending = false, children, ...rest }: Props) {
  const [sent, setSent] = useState<FormData | null>(null);
  return (
    <form
      {...rest}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | HTMLInputElement | null;
        const data = new FormData(e.currentTarget, submitter);
        setSent(data);
        startTransition(() => action(data));
      }}
    >
      <StatusCtx.Provider value={{ pending, data: pending ? sent : null }}>{children}</StatusCtx.Provider>
    </form>
  );
}
