import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type SelectFieldProps = Omit<ComponentProps<"select">, "className"> & {
  id: string;
  label: string;
  /** Step number shown before the label in a guided check. */
  step?: number;
  className?: string;
};

/** Labelled native select in the storefront field style, for the PowerTRONIC and FuelX filters and selectors. */
export function SelectField({ id, label, step, className, children, disabled, ...props }: SelectFieldProps) {
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className={cn("field-label", disabled && "text-text-muted")}>
        {step != null && (
          <span className={cn("mr-2 font-heading tabular-nums", !disabled && "text-brand")}>
            <span className="sr-only">Step </span>
            {step}
          </span>
        )}{" "}
        {label}
      </label>
      <div className="relative">
        <select id={id} disabled={disabled} className="field cursor-pointer appearance-none truncate pr-10" {...props}>
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
      </div>
    </div>
  );
}
