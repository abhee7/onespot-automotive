"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-text-muted">
        {label}
        {required && <span className="text-brand"> *</span>}
      </Label>
      {children}
      {hint && !error && <p className="text-xs text-text-muted">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Register option: empty -> null, otherwise Number. Pair with zod `z.number().nullable()` or required number. */
export const numberField = { setValueAs: (v: unknown) => (v === "" || v == null ? undefined : Number(v)) };
export const nullableNumberField = { setValueAs: (v: unknown) => (v === "" || v == null ? null : Number(v)) };

export function applyServerErrors<T extends FieldValues>(setError: UseFormSetError<T>, fieldErrors?: Record<string, string[] | undefined>) {
  if (!fieldErrors) return;
  for (const [k, v] of Object.entries(fieldErrors)) {
    if (v?.[0] && k !== "_") setError(k as Path<T>, { type: "server", message: v[0] });
  }
}

export function Section({ title, description, children, className }: { title: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl bg-card shadow-[var(--admin-shadow)]", className)}>
      <div className="border-b border-border px-4 py-3">
        <h3 className="font-heading text-sm font-semibold tracking-tight">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-text-muted">{description}</p>}
      </div>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

/** Editable list of single-line strings (features, parts used). */
export function StringListEditor({
  value,
  onChange,
  placeholder,
  addLabel = "Add item",
}: {
  value: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  addLabel?: string;
}) {
  return (
    <div className="space-y-2">
      {value.map((item, i) => (
        <div key={i} className="flex gap-2">
          <Input
            value={item}
            placeholder={placeholder}
            aria-label={`Item ${i + 1}`}
            onChange={(e) => onChange(value.map((v, idx) => (idx === i ? e.target.value : v)))}
          />
          <Button type="button" variant="ghost" size="icon" aria-label="Remove item" onClick={() => onChange(value.filter((_, idx) => idx !== i))}>
            <X />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, ""])}>
        <Plus /> {addLabel}
      </Button>
    </div>
  );
}

/** Chip input: Enter or comma adds a tag. */
export function ChipInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState("");
  function commit() {
    const t = draft.trim().replace(/,$/, "").trim();
    if (t && !value.includes(t)) onChange([...value, t]);
    setDraft("");
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-sm border border-line bg-surface-2 px-2 py-0.5 text-xs">
            {t}
            <button type="button" aria-label={`Remove ${t}`} className="text-text-muted hover:text-foreground" onClick={() => onChange(value.filter((v) => v !== t))}>
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <Input
        value={draft}
        placeholder={placeholder ?? "Type a tag and press Enter"}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            commit();
          }
        }}
      />
    </div>
  );
}
