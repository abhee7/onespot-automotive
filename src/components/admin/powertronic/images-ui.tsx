// Presentational helpers for Admin → PowerTRONIC → Images (server- and client-safe: no hooks).
import { ExternalLink, ImageOff } from "lucide-react";
import { ImagePermissionPill } from "@/components/admin/catalogue-ui";
import { ProductImageType } from "@/generated/prisma/enums";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

export const IMAGE_TYPES = Object.values(ProductImageType);

export const IMAGE_TYPE_LABEL: Record<string, string> = {
  PRODUCT: "Product",
  CONNECTOR_HARNESS: "Connector / harness",
  INSTALLATION: "Installation",
  KIT: "Kit",
  PACKAGING: "Packaging",
  GALLERY: "Gallery",
};

export const imageTypeLabel = (t: string | null | undefined) => (t ? (IMAGE_TYPE_LABEL[t] ?? t) : "—");

/** Wording used on this screen (overrides the catalogue-wide "Awaiting permission"). */
export const PT_PERMISSION_LABEL: Record<string, string> = {
  AWAITING_PERMISSION: "Image permission pending",
  AUTHORIZED: "Authorised – not uploaded",
  UPLOADED: "Uploaded",
};

export const PT_PERMISSION_FILTERS = ["AWAITING_PERMISSION", "AUTHORIZED", "UPLOADED"] as const;

export function PtPermissionPill({ permission }: { permission: string }) {
  return <ImagePermissionPill permission={permission} labels={PT_PERMISSION_LABEL} />;
}

const CLOUDINARY = "https://res.cloudinary.com/";

/**
 * Inline preview ONLY for images we host (UPLOADED to Cloudinary). Third-party originals are never embedded,
 * even in admin: they get a neutral placeholder and a "View original" link instead.
 */
export function PtImageThumb({ permission, url, alt, className }: { permission: string; url: string; alt: string; className?: string }) {
  const hosted = permission === "UPLOADED" && url.startsWith(CLOUDINARY);
  return (
    <div className={cn("flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-2", className)}>
      {hosted ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl(url, 240)} alt={alt} loading="lazy" className="size-full object-cover" />
      ) : (
        <span className="flex flex-col items-center gap-1 px-1 text-center text-[10px] leading-tight text-text-muted">
          <ImageOff className="size-4" aria-hidden />
          {permission === "UPLOADED" ? "Preview unavailable" : "Not hosted yet"}
        </span>
      )}
    </div>
  );
}

/** External link that never leaks the admin URL or gives the target page a handle on this window. */
export function ExtLink({ href, children, className }: { href: string | null; children: React.ReactNode; className?: string }) {
  if (!href) return <span className="text-xs text-text-muted">—</span>;
  let safe = false;
  try {
    const u = new URL(href);
    safe = u.protocol === "https:" || u.protocol === "http:";
  } catch {
    safe = false;
  }
  if (!safe) return <span className="break-all font-mono text-xs text-text-muted">{href}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn("inline-flex items-center gap-1 text-xs text-brand hover:underline", className)}>
      {children}
      <ExternalLink className="size-3" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** Turns the service's upload `errors` (strings or `{ error }`-like objects) into readable lines. */
export function uploadErrorLines(errors: unknown): string[] {
  if (!Array.isArray(errors)) return typeof errors === "string" && errors ? [errors] : [];
  return errors.map((e) => {
    if (typeof e === "string") return e;
    if (e && typeof e === "object") {
      const o = e as Record<string, unknown>;
      const msg = typeof o.error === "string" ? o.error : typeof o.message === "string" ? o.message : null;
      const who = typeof o.alt === "string" ? o.alt : typeof o.id === "string" ? o.id : typeof o.imageId === "string" ? o.imageId : null;
      if (msg) return who ? `${who}: ${msg}` : msg;
    }
    return String(e);
  });
}

export function hostOf(href: string | null): string | null {
  if (!href) return null;
  try {
    return new URL(href).hostname;
  } catch {
    return null;
  }
}
