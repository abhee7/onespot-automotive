"use client";

import { useState } from "react";
import type { AdminResult } from "@/actions/admin/result";
import { Switch } from "@/components/ui/switch";
import { useServerAction } from "./use-server-action";

/** Switch that immediately persists through a server action (optimistic with rollback). */
export function ActionSwitch({
  checked,
  action,
  label,
  onMessage = "Updated",
  offMessage = "Updated",
}: {
  checked: boolean;
  action: (next: boolean) => Promise<AdminResult>;
  label: string;
  /** Plain strings (not functions) so Server Components can render this switch. */
  onMessage?: string;
  offMessage?: string;
}) {
  const [value, setValue] = useState(checked);
  const [prev, setPrev] = useState(checked);
  if (prev !== checked) {
    setPrev(checked);
    setValue(checked);
  }
  const { run, pending } = useServerAction();
  return (
    <Switch
      size="sm"
      checked={value}
      disabled={pending}
      aria-label={label}
      onCheckedChange={(next) => {
        setValue(next);
        run(() => action(next), {
          success: next ? onMessage : offMessage,
          onError: () => setValue(!next),
        });
      }}
    />
  );
}
