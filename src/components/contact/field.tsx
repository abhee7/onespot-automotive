import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// 16px text in the controls, so iOS does not zoom in on focus
export const inputClass = "h-11 px-3 text-base";
export const textareaClass = "min-h-32 px-3 py-2.5 text-base";
export const selectTriggerClass = "h-11 w-full px-3 text-base";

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
      <Label htmlFor={id} className="text-sm font-medium">
        {label}
        {required && <span className="text-brand" aria-hidden="true"> *</span>}
      </Label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm leading-relaxed text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm leading-relaxed text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function describedBy(id: string, error?: string, hint?: string) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}
