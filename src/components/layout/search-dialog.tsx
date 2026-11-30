"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Loader2, Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatINR, imageUrl } from "@/lib/format";

type Hit = {
  id: string;
  name: string;
  slug: string;
  price: number;
  priceFrom?: number;
  variantCount?: number;
  image: string | null;
  category: string;
};

type SearchDialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

export function SearchDialog({ open, onOpenChange }: SearchDialogProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ q: string; items: Hit[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const q = query.trim();
  const searchable = q.length >= 2;
  const loading = searchable && result?.q !== q && !failed;
  const items = searchable && result?.q === q ? result.items : [];

  // Cmd/Ctrl + K opens the dialog from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  // Debounced fetch.
  useEffect(() => {
    if (!open || q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error("bad response");
        const data = (await res.json()) as { items: Hit[] };
        setFailed(false);
        setResult({ q, items: data.items });
      } catch (err) {
        if ((err as Error).name !== "AbortError") setFailed(true);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, open]);

  function close() {
    onOpenChange(false);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!q) return;
    close();
    router.push(`/shop?q=${encodeURIComponent(q)}`);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[10%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogTitle className="sr-only">Search products</DialogTitle>
        <DialogDescription className="sr-only">Type at least two characters to search the catalogue.</DialogDescription>
        <form onSubmit={submit} role="search" className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            autoComplete="off"
            placeholder="Search helmets, exhausts, crash guards…"
            aria-label="Search products"
            className="h-14 flex-1 bg-transparent text-base text-white outline-none placeholder:text-text-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {loading && <Loader2 className="size-4 animate-spin text-text-muted" aria-label="Searching" />}
          <kbd className="hidden rounded-sm border border-line px-1.5 py-0.5 font-heading text-[10px] uppercase tracking-wider text-text-muted sm:block">
            Esc
          </kbd>
        </form>

        <div className="max-h-[60vh] overflow-y-auto" aria-live="polite">
          {!searchable && <p className="px-4 py-8 text-center text-sm text-text-muted">Start typing to search the collection.</p>}
          {failed && searchable && <p className="px-4 py-8 text-center text-sm text-text-muted">Search is unavailable right now.</p>}
          {searchable && !loading && !failed && items.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-text-muted">No products found for &ldquo;{q}&rdquo;.</p>
          )}
          {items.length > 0 && (
            <ul className="divide-y divide-line">
              {items.map((it) => (
                <li key={it.id}>
                  <Link
                    href={`/products/${it.slug}`}
                    onClick={close}
                    className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-surface-2 focus-visible:bg-surface-2"
                  >
                    <span className="relative size-14 shrink-0 overflow-hidden rounded-sm border border-line bg-surface">
                      {it.image && (
                        <Image src={imageUrl(it.image, 160)} alt="" fill sizes="56px" className="object-cover" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-heading text-sm font-semibold">{it.name}</span>
                      <span className="block text-xs uppercase tracking-wider text-text-muted">{it.category}</span>
                    </span>
                    <span className="font-heading text-sm font-semibold tabular-nums">{(it.variantCount ?? 0) > 1 ? `From ${formatINR(it.priceFrom ?? it.price)}` : formatINR(it.price)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {searchable && (
          <Link
            href={`/shop?q=${encodeURIComponent(q)}`}
            onClick={close}
            className="group flex items-center justify-between border-t border-line px-4 py-3.5 font-heading text-xs font-semibold uppercase tracking-[0.16em] transition-colors hover:text-brand"
          >
            View all results
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}
