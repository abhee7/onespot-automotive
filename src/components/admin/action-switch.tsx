"use client";

import { useState } from "react";
import type { AdminResult } from "@/actions/admin/result";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "./confirm-dialog";
import { useServerAction } from "./use-server-action";

/** Switch that immediately persists through a server action (optimistic with rollback). */
export function ActionSwitch({
  checked,
  action,
  label,
  onMessage = "Updated",
  offMessage = "Updated",
  disabled,
  confirm,
}: {
  checked: boolean;
  action: (next: boolean) => Promise<AdminResult>;
  label: string;
  /** Plain strings (not functions) so Server Components can render this switch. */
  onMessage?: string;
  offMessage?: string;
  disabled?: boolean;
  /** Ask first, with these words for switching on and off. */
  confirm?: { on: { title: string; description: string }; off: { title: string; description: string } };
}) {
  const [value, setValue] = useState(checked);
  const [prev, setPrev] = useState(checked);
  const [asking, setAsking] = useState<boolean | null>(null);
  if (prev !== checked) {
    setPrev(checked);
    setValue(checked);
  }
  const { run, pending } = useServerAction();

  function apply(next: boolean) {
    setAsking(null);
    setValue(next);
    run(() => action(next), {
      success: next ? onMessage : offMessage,
      onError: () => setValue(!next),
    });
  }

  const words = asking === null || !confirm ? null : asking ? confirm.on : confirm.off;
  return (
    <>
      <Switch size="sm" checked={value} disabled={pending || disabled} aria-label={label} onCheckedChange={(next) => (confirm ? setAsking(next) : apply(next))} />
      {words && asking !== null && (
        <ConfirmDialog open onOpenChange={(o) => !o && setAsking(null)} title={words.title} description={words.description} confirmLabel={asking ? "Switch on" : "Switch off"} onConfirm={() => apply(asking)} />
      )}
    </>
  );
}
