import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const inputClass = "h-11 rounded-md border-line bg-surface px-3 text-sm";
export const textareaClass = "min-h-32 rounded-md border-line bg-surface px-3 py-2.5 text-sm";
export const selectTriggerClass = "h-11 w-full rounded-md border-line bg-surface px-3 text-sm";

type FieldProps = {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
};

/** Label + control + error wrapper. The control must set id, aria-invalid and aria-describedby via the helpers below. */
export function Field({ id, label, error, hint, required, className, children }: FieldProps) {
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id} className="font-heading text-[11px] font-semibold uppercase tracking-[0.16em]">
        {label}
        {required && <span className="text-brand" aria-hidden="true"> *</span>}
      </Label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function describedBy(id: string, error?: string, hint?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}
