"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Check, Copy, Loader2, Pencil, Upload } from "lucide-react";
import { toast } from "sonner";
import { deleteMediaAction, updateMediaAltAction } from "@/actions/admin/media";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { Pill } from "./common";
import { ConfirmDelete } from "./confirm-delete";
import { FormDialog } from "./form-dialog";
import { uploadImage } from "./image-tools";
import { runConfirmed } from "./reauth";

type Item = { id: string; url: string; alt: string; folder: string; provider: string; bytes: number | null; createdAt: string };
const FOLDERS = ["products", "modifications", "gallery", "brand", "general"];

function kb(n: number | null) {
  return n == null ? "" : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

export function MediaLibrary({
  items,
  folders,
  activeFolder,
  providerLabel,
  canUpload = true,
  canDelete = true,
}: {
  items: Item[];
  folders: { folder: string; count: number }[];
  activeFolder: string;
  providerLabel: "Cloudinary" | "Local";
  /** upload and alt text */
  canUpload?: boolean;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploadFolder, setUploadFolder] = useState(FOLDERS.includes(activeFolder) ? activeFolder : "general");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [editing, setEditing] = useState<Item | null>(null);
  const [alt, setAlt] = useState("");
  const [savingAlt, setSavingAlt] = useState(false);

  async function upload(files: FileList | File[] | null) {
    if (!files || !files.length) return;
    setBusy(true);
    let okCount = 0;
    for (const f of Array.from(files)) {
      try {
        await uploadImage(f, uploadFolder);
        okCount++;
      } catch (e) {
        toast.error(`${f.name}: ${e instanceof Error ? e.message : "Upload failed"}`);
      }
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (okCount) {
      toast.success(`${okCount} image${okCount === 1 ? "" : "s"} uploaded`);
      router.refresh();
    }
  }

  async function copy(item: Item) {
    const full = item.url.startsWith("/") ? `${window.location.origin}${item.url}` : item.url;
    try {
      await navigator.clipboard.writeText(full);
      setCopied(item.id);
      toast.success("URL copied");
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("Could not copy. Select the URL manually.");
    }
  }

  async function saveAlt(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSavingAlt(true);
    try {
      const res = await runConfirmed(() => updateMediaAltAction(editing.id, { alt }));
      if (res.ok) {
        toast.success("Alt text saved");
        setEditing(null);
        router.refresh();
      } else toast.error(res.error);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSavingAlt(false);
    }
  }

  return (
    <div className="space-y-4">
      {canUpload && (
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void upload(e.dataTransfer.files);
        }}
        className={cn("flex flex-col items-center gap-3 rounded-md border border-dashed px-4 py-8 text-center transition-colors", drag ? "border-brand bg-brand/5" : "border-line bg-card")}
      >
        {busy ? <Loader2 className="size-6 animate-spin text-brand" /> : <Upload className="size-6 text-text-muted" strokeWidth={1.25} />}
        <p className="text-sm">Drag and drop images here, or</p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,image/avif" onChange={(e) => upload(e.target.files)} />
          <Button variant="brand" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}>
            Choose files
          </Button>
          <Select value={uploadFolder} onValueChange={setUploadFolder}>
            <SelectTrigger size="sm" aria-label="Upload folder" className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FOLDERS.map((f) => (
                <SelectItem key={f} value={f}>
                  Folder: {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-text-muted">
          JPEG, PNG, WebP, AVIF · max 4 MB · Storage: <Pill tone={providerLabel === "Cloudinary" ? "green" : "amber"}>{providerLabel}</Pill>
          {providerLabel === "Local" && " (saved to /public/uploads, for local development)"}
        </p>
      </div>
      )}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by folder">
        {[{ folder: "all", count: folders.reduce((s, f) => s + f.count, 0) }, ...folders].map((f) => (
          <Button key={f.folder} asChild size="xs" variant={activeFolder === f.folder ? "default" : "outline"}>
            <Link href={f.folder === "all" ? "/admin/media" : `/admin/media?folder=${f.folder}`}>
              {f.folder} ({f.count})
            </Link>
          </Button>
        ))}
      </div>

      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-line py-14 text-center text-sm text-text-muted">No images in this folder yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {items.map((m) => (
            <li key={m.id} className="overflow-hidden rounded-xl bg-card shadow-[var(--admin-shadow)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt={m.alt} loading="lazy" className="aspect-square w-full bg-surface-2 object-cover" />
              <div className="space-y-1.5 p-2">
                <p className="truncate text-xs" title={m.alt || undefined}>
                  {m.alt || <span className="text-text-muted">No alt text</span>}
                </p>
                <div className="flex items-center gap-1 text-[10px] text-text-muted">
                  <Pill>{m.folder}</Pill>
                  <span>{kb(m.bytes)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <Button variant="ghost" size="icon-sm" aria-label="Copy URL" title="Copy URL" onClick={() => copy(m)}>
                    {copied === m.id ? <Check className="text-success" /> : <Copy />}
                  </Button>
                  {canUpload && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Edit alt text"
                    title="Edit alt text"
                    onClick={() => {
                      setEditing(m);
                      setAlt(m.alt);
                    }}
                  >
                    <Pencil />
                  </Button>
                  )}
                  {canDelete && (
                  <ConfirmDelete
                    action={deleteMediaAction.bind(null, m.id)}
                    title="Delete this image?"
                    description="The file is removed from the library and from storage. Products or pages still using its URL will show a broken image. This cannot be undone."
                    successMessage="Image deleted"
                  />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <FormDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)} title="Edit alt text" description="Describe the image for screen readers and SEO." onSubmit={saveAlt} submitting={savingAlt}>
        <Input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={200} aria-label="Alt text" autoFocus />
      </FormDialog>
    </div>
  );
}
