"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ImageIcon, Library, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { listMediaAction } from "@/actions/admin/media";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { isAllowedImageUrl } from "@/validations/admin";
import { cn } from "@/lib/utils";
import { ImagePermissionPill } from "./catalogue-ui";
import { Thumb } from "./common";

export type ImageItem = { url: string; alt: string; id?: string; permission?: string };
type MediaItem = Awaited<ReturnType<typeof listMediaAction>>[number];

/** Same limit as the upload route; checked here too so a large file is refused before it is sent. */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export async function uploadImage(file: File, folder: string, alt?: string): Promise<{ id: string; url: string }> {
  if (file.size > MAX_IMAGE_BYTES) throw new Error("The file is larger than 4 MB.");
  const fd = new FormData();
  fd.set("file", file);
  fd.set("folder", folder);
  if (alt) fd.set("alt", alt);
  const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
  const json = (await res.json().catch(() => ({}))) as { id?: string; url?: string; error?: string };
  if (!res.ok || !json.url || !json.id) throw new Error(json.error ?? "Upload failed");
  return { id: json.id, url: json.url };
}

export function MediaPickerDialog({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (item: { url: string; alt: string }) => void;
}) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [folder, setFolder] = useState("all");

  async function load(f: string) {
    setItems(null);
    try {
      setItems(await listMediaAction(f));
    } catch {
      setItems([]);
      toast.error("Could not load the media library");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (o) {
          setFolder("all");
          void load("all");
        }
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-hidden sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Media library</DialogTitle>
          <DialogDescription>Choose an existing image.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-1.5">
          {["all", "products", "modifications", "gallery", "brand", "general"].map((f) => (
            <Button
              key={f}
              type="button"
              size="xs"
              variant={folder === f ? "default" : "outline"}
              onClick={() => {
                setFolder(f);
                void load(f);
              }}
            >
              {f}
            </Button>
          ))}
        </div>
        <div className="max-h-[55vh] overflow-y-auto pr-1">
          {items === null ? (
            <p className="flex items-center gap-2 py-10 text-sm text-text-muted">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </p>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-sm text-text-muted">No images in this folder yet.</p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
              {items.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    className="group block w-full overflow-hidden rounded-sm border border-line text-left hover:border-brand focus-visible:border-brand"
                    onClick={() => {
                      onPick({ url: m.url, alt: m.alt });
                      onOpenChange(false);
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.url} alt={m.alt} loading="lazy" className="aspect-square w-full object-cover" />
                    <span className="block truncate px-1.5 py-1 text-[11px] text-text-muted">{m.alt || m.folder}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Upload button + media library + paste-URL, calling onAdd for each image chosen. */
export function AddImageControls({
  folder,
  multiple,
  onAdd,
  disabled,
}: {
  folder: string;
  multiple?: boolean;
  onAdd: (item: { url: string; alt: string }) => void;
  disabled?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [url, setUrl] = useState("");

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    for (const file of Array.from(files)) {
      try {
        const up = await uploadImage(file, folder);
        onAdd({ url: up.url, alt: "" });
        toast.success(`Uploaded ${file.name}`);
      } catch (e) {
        toast.error(`${file.name}: ${e instanceof Error ? e.message : "Upload failed"}`);
      }
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  function addUrl() {
    const v = url.trim();
    if (!v) return;
    if (!isAllowedImageUrl(v)) {
      toast.error("Use an uploaded image, or an images.unsplash.com / res.cloudinary.com URL");
      return;
    }
    onAdd({ url: v, alt: "" });
    setUrl("");
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple={multiple} hidden onChange={(e) => handleFiles(e.target.files)} />
        <Button type="button" variant="outline" size="sm" disabled={disabled || busy} onClick={() => fileRef.current?.click()}>
          {busy ? <Loader2 className="animate-spin" /> : <Upload />} Upload
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setPickerOpen(true)}>
          <Library /> Media library
        </Button>
      </div>
      <div className="flex gap-2">
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste image URL (Unsplash, Cloudinary or /uploads/…)"
          aria-label="Image URL"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addUrl();
            }
          }}
        />
        <Button type="button" variant="secondary" size="sm" className="h-9" disabled={disabled} onClick={addUrl}>
          <Plus /> Add URL
        </Button>
      </div>
      <p className="text-[11px] text-text-muted">JPEG, PNG, WebP or AVIF · max 4 MB.</p>
      <MediaPickerDialog open={pickerOpen} onOpenChange={setPickerOpen} onPick={onAdd} />
    </div>
  );
}

/** Single image field (logo, cover, category image). */
export function ImageUrlField({
  value,
  onChange,
  folder,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  folder: string;
  error?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-3">
        <Thumb src={value || null} className="size-20" />
        <div className="min-w-0 flex-1 space-y-2">
          <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Image URL or /uploads/…" aria-label="Image URL" aria-invalid={!!error} />
          <AddImageControls folder={folder} onAdd={(i) => onChange(i.url)} />
        </div>
      </div>
      {value && (
        <Button type="button" variant="ghost" size="xs" onClick={() => onChange("")}>
          <Trash2 /> Remove image
        </Button>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

/** Ordered list of images with alt text, reorder, remove. */
export function ImageListEditor({
  value,
  onChange,
  folder,
  max = 12,
}: {
  value: ImageItem[];
  onChange: (v: ImageItem[]) => void;
  folder: string;
  max?: number;
}) {
  const latestRef = useRef(value);
  useEffect(() => {
    latestRef.current = value;
  }, [value]);
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }
  return (
    <div className="space-y-3">
      {value.length === 0 ? (
        <div className="flex flex-col items-center rounded-sm border border-dashed border-line py-8 text-sm text-text-muted">
          <ImageIcon className="mb-2 size-6" strokeWidth={1.25} />
          No images yet. The first image is the primary image.
        </div>
      ) : (
        <ul className="space-y-2">
          {value.map((img, i) => (
            <li key={`${img.url}-${i}`} className={cn("flex items-center gap-3 rounded-sm border border-line bg-surface-2/50 p-2")}>
              <Thumb src={img.url} className="size-14" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate text-xs text-text-muted">
                  {i === 0 && <span className="mr-1.5 rounded-sm bg-brand/15 px-1.5 py-0.5 font-medium text-brand">Primary</span>}
                  {img.permission && (
                    <span className="mr-1.5 inline-block align-middle">
                      <ImagePermissionPill permission={img.permission} />
                    </span>
                  )}
                  {img.url}
                </p>
                <Input
                  value={img.alt}
                  placeholder="Alt text (describe the image)"
                  aria-label={`Alt text for image ${i + 1}`}
                  onChange={(e) => onChange(value.map((v, idx) => (idx === i ? { ...v, alt: e.target.value } : v)))}
                />
              </div>
              <div className="flex shrink-0 flex-col gap-0.5 sm:flex-row">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Move down" disabled={i === value.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove image" className="hover:text-danger" onClick={() => onChange(value.filter((_, idx) => idx !== i))}>
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <AddImageControls
        folder={folder}
        multiple
        disabled={value.length >= max}
        onAdd={(item) => {
          // uploads resolve one by one; append to the latest list, not the render-time snapshot
          const next = [...latestRef.current, item];
          latestRef.current = next;
          onChange(next);
        }}
      />
    </div>
  );
}

