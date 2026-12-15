"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type FilterDef = { name: string; label: string; options: { value: string; label: string }[] };

export function FilterBar({ searchPlaceholder = "Search…", filters = [], hideSearch, keep = [] }: { searchPlaceholder?: string; filters?: FilterDef[]; hideSearch?: boolean; /** parameters that Clear leaves in place */ keep?: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [, start] = useTransition();
  const urlQ = sp.get("q") ?? "";
  const [q, setQ] = useState(urlQ);
  const lastPushed = useRef(urlQ);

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

  useEffect(() => {
    if (q === lastPushed.current) return;
    const t = setTimeout(() => {
      lastPushed.current = q;
      push({ q: q.trim() || undefined });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const hasFilters = !!(urlQ || filters.some((f) => sp.get(f.name)));

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {!hideSearch && (
        <div className="relative min-w-52 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} aria-label="Search" className="pl-8" />
        </div>
      )}
      {filters.map((f) => (
        <Select key={f.name} value={sp.get(f.name) ?? "all"} onValueChange={(v) => push({ [f.name]: v === "all" ? undefined : v })}>
          <SelectTrigger size="sm" className="min-w-32" aria-label={f.label}>
            <SelectValue placeholder={f.label} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All · {f.label}</SelectItem>
            {f.options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            lastPushed.current = "";
            const kept = new URLSearchParams(keep.flatMap((k) => (sp.get(k) ? [[k, sp.get(k)!]] : []))).toString();
            start(() => router.replace(kept ? `${pathname}?${kept}` : pathname));
          }}
        >
          <X /> Clear
        </Button>
      )}
    </div>
  );
}
