"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Bike, LayoutGrid, Loader2, Search, ShoppingBag, Tag, X } from "lucide-react";
import { useReturnFocus } from "@/components/shared/use-return-focus";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatINR, imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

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

const SHORTCUTS = [
  { href: "/shop-by-bike", label: "Shop by bike", text: "Parts listed for your motorcycle", Icon: Bike },
  { href: "/categories", label: "Categories", text: "Browse by type of part", Icon: LayoutGrid },
  { href: "/brands", label: "Brands", text: "Brands we deal in", Icon: Tag },
  { href: "/shop", label: "All products", text: "The whole online shop", Icon: ShoppingBag },
];

export function SearchDialog({ open, onOpenChange }: SearchDialogProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ q: string; items: Hit[] } | null>(null);
  /** The query that failed, so typing something else tries again with a normal loading state. */
  const [failedFor, setFailedFor] = useState<string | null>(null);
  /** Suggestion picked with the arrow keys; -1 is the text field itself. */
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const returnFocus = useReturnFocus();

  const q = query.trim();
  const searchable = q.length >= 2;
  const failed = searchable && failedFor === q;
  const loading = searchable && result?.q !== q && !failed;
  const items = searchable && result?.q === q ? result.items : [];
  const allHref = `/shop?q=${encodeURIComponent(q)}`;
  const optionId = (i: number) => `${listId}-${i}`;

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
        setFailedFor(null);
        setResult({ q, items: data.items });
      } catch (err) {
        if ((err as Error).name !== "AbortError") setFailedFor(q);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, open]);

  function close() {
    onOpenChange(false);
    setActive(-1);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!q) return;
    const hit = items[active];
    close();
    router.push(hit ? `/products/${hit.slug}` : allHref);
  }

  function onInputKey(e: React.KeyboardEvent) {
    if (items.length === 0 || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const stops = items.length + 1; // the field plus every suggestion
    const next = ((active + 1 + (e.key === "ArrowDown" ? 1 : -1) + stops) % stops) - 1;
    setActive(next);
    document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
  }

  const status = !searchable
    ? ""
    : loading
      ? "Searching"
      : failed
        ? "Search is unavailable right now"
        : items.length === 0
          ? `No products found for ${q}`
          : `${items.length} ${items.length === 1 ? "suggestion" : "suggestions"}. Use the arrow keys to choose.`;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setActive(-1);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="left-0 top-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 bg-ink-2 p-0 shadow-lift ring-0 sm:left-1/2 sm:top-[9vh] sm:h-auto sm:max-h-[82vh] sm:max-w-2xl sm:-translate-x-1/2 sm:rounded-panel sm:border sm:border-line-strong"
        onCloseAutoFocus={returnFocus.onCloseAutoFocus}
        onOpenAutoFocus={(e) => {
          returnFocus.onOpenAutoFocus();
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogTitle className="sr-only">Search products</DialogTitle>
        <DialogDescription className="sr-only">Type at least two characters to search the catalogue.</DialogDescription>
        <form onSubmit={submit} role="search" className="flex shrink-0 items-center gap-3 border-b border-line py-2 pl-5 pr-2 sm:pl-6 sm:pr-3">
          {loading ? (
            <Loader2 className="size-5 shrink-0 animate-spin text-brand" aria-hidden="true" />
          ) : (
            <Search className="size-5 shrink-0 text-text-muted" aria-hidden="true" />
          )}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(-1);
            }}
            onKeyDown={onInputKey}
            type="search"
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls={items.length > 0 ? listId : undefined}
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
            aria-autocomplete="list"
            aria-label="Search products"
            autoComplete="off"
            enterKeyHint="search"
            maxLength={80}
            placeholder="Search by part, brand or SKU"
            className="h-14 min-w-0 flex-1 bg-transparent text-lg text-white outline-none placeholder:text-text-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="lg"
              className="px-3 text-text-muted"
              onClick={() => {
                setQuery("");
                setActive(-1);
                inputRef.current?.focus();
              }}
            >
              Clear
            </Button>
          )}
          <DialogClose asChild>
            <Button type="button" variant="ghost" size="icon-touch" aria-label="Close search">
              <X />
            </Button>
          </DialogClose>
        </form>
        <p className="sr-only" role="status">
          {status}
        </p>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {!searchable && (
            <div className="p-5 sm:p-6">
              <p className="text-sm text-text-muted">{q ? "Keep typing: two characters or more." : "Or go straight to"}</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {SHORTCUTS.map(({ href, label, text, Icon }) => (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={close}
                      className="flex items-center gap-4 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-surface-2"
                    >
                      <Icon className="size-5 shrink-0 text-brand" strokeWidth={1.5} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block font-heading text-[0.9375rem] font-medium">{label}</span>
                        <span className="block text-sm text-text-muted">{text}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {loading && (
            <ul aria-hidden="true" className="p-2 sm:p-3">
              {[0, 1, 2, 3].map((i) => (
                <li key={i} className="flex items-center gap-4 p-3">
                  <span className="skeleton size-16 shrink-0" />
                  <span className="flex-1 space-y-2.5">
                    <span className="skeleton block h-4 w-3/5" />
                    <span className="skeleton block h-3.5 w-1/3" />
                  </span>
                </li>
              ))}
            </ul>
          )}

          {failed && (
            <div className="px-6 py-12 text-center">
              <p className="type-h4">Suggestions are unavailable right now</p>
              <p className="mt-2 text-[0.9375rem] text-text-muted">You can still open the full results below.</p>
            </div>
          )}

          {searchable && !loading && !failed && items.length === 0 && (
            <div className="px-6 py-12 text-center">
              <p className="type-h4 break-words">No products found for &ldquo;{q}&rdquo;</p>
              <p className="mt-2 text-[0.9375rem] text-text-muted">Try a shorter word, a brand name or your motorcycle&apos;s model.</p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button asChild variant="surface" size="lg">
                  <Link href="/shop-by-bike" onClick={close}>
                    Shop by bike
                  </Link>
                </Button>
                <Button asChild variant="surface" size="lg">
                  <Link href="/contact" onClick={close}>
                    Ask us for it
                  </Link>
                </Button>
              </div>
            </div>
          )}

          {items.length > 0 && (
            <ul id={listId} role="listbox" aria-label="Suggestions" className="p-2 sm:p-3">
              {items.map((it, i) => (
                <li key={it.id} role="presentation">
                  <Link
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === active}
                    href={`/products/${it.slug}`}
                    onClick={close}
                    onMouseMove={() => active !== i && setActive(i)}
                    className={cn(
                      "flex items-center gap-4 rounded-card p-3 transition-colors focus-visible:-outline-offset-2",
                      i === active ? "bg-surface-2" : "focus-visible:bg-surface-2",
                    )}
                  >
                    <span className="relative isolate size-16 shrink-0 overflow-hidden rounded-lg bg-(--plinth)">
                      {it.image && <Image src={imageUrl(it.image, 200)} alt="" fill sizes="64px" className="object-contain mix-blend-multiply" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 font-heading text-[0.9375rem] font-medium leading-snug">{it.name}</span>
                      <span className="mt-0.5 block text-sm text-text-muted">{it.category}</span>
                    </span>
                    <span className="shrink-0 font-heading text-[0.9375rem] font-semibold tabular-nums">
                      {(it.variantCount ?? 0) > 1 ? `From ${formatINR(it.priceFrom ?? it.price)}` : formatINR(it.price)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {searchable && (items.length > 0 || failed) && (
          <Link
            href={allHref}
            onClick={close}
            className="group flex min-h-14 shrink-0 items-center justify-between gap-4 border-t border-line px-5 font-heading text-[0.9375rem] font-medium transition-colors hover:text-brand focus-visible:-outline-offset-2 sm:px-6"
          >
            <span className="min-w-0 truncate">See all results for &ldquo;{q}&rdquo;</span>
            <ArrowRight className="size-4 shrink-0 transition-transform duration-300 ease-out-expo group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        )}
      </DialogContent>
    </Dialog>
  );
}
