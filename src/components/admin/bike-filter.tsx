"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Brand = { id: string; name: string; motorcycles: { slug: string; model: string; yearFrom: number; yearTo: number | null }[] };

/** "Fits motorcycle" filter: brand -> model (+ optional year). Writes ?bike=<slug>&year=<yyyy>. */
export function BikeFilter({ brands }: { brands: Brand[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [, start] = useTransition();
  const bike = sp.get("bike") ?? "";
  const initialBrand = brands.find((b) => b.motorcycles.some((m) => m.slug === bike))?.id ?? "";
  const [brandId, setBrandId] = useState(initialBrand);
  const [year, setYear] = useState(sp.get("year") ?? "");
  const brand = brands.find((b) => b.id === brandId);

  function push(next: Record<string, string | undefined>) {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    p.delete("page");
    const qs = p.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname));
  }

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <span className="text-xs font-medium text-text-muted">Fits motorcycle:</span>
      <Select
        value={brandId || "all"}
        onValueChange={(v) => {
          setBrandId(v === "all" ? "" : v);
          setYear("");
          push({ bike: undefined, year: undefined });
        }}
      >
        <SelectTrigger size="sm" className="min-w-36" aria-label="Motorcycle brand">
          <SelectValue placeholder="Any brand" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Any brand</SelectItem>
          {brands.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={bike || "all"} disabled={!brand} onValueChange={(v) => push({ bike: v === "all" ? undefined : v, year: v === "all" ? undefined : year || undefined })}>
        <SelectTrigger size="sm" className="min-w-40" aria-label="Motorcycle model">
          <SelectValue placeholder="Any model" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Any model</SelectItem>
          {brand?.motorcycles.map((m) => (
            <SelectItem key={m.slug} value={m.slug}>
              {m.model}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        type="number"
        className="h-8 w-24"
        placeholder="Year"
        aria-label="Model year"
        disabled={!bike}
        value={year}
        onChange={(e) => setYear(e.target.value)}
        onBlur={() => push({ year: year || undefined })}
        onKeyDown={(e) => e.key === "Enter" && push({ year: year || undefined })}
      />
    </div>
  );
}
