import Image from "next/image";
import { ImagePlaceholder } from "@/components/shared/image-placeholder";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

const RATIO = {
  square: "aspect-square",
  "4/5": "aspect-[4/5]",
  "4/3": "aspect-[4/3]",
  "3/2": "aspect-[3/2]",
  "16/9": "aspect-video",
  "21/9": "aspect-[21/9]",
  /** Fills its positioned parent instead of setting a height. */
  fill: "absolute inset-0",
} as const;

const SCRIM = { bottom: "scrim-bottom", left: "scrim-left", page: "scrim-page" } as const;

type MediaFrameProps = {
  src: string | null | undefined;
  /** Describe the photo; pass "" when it is decorative. */
  alt: string;
  /** next/image `sizes`: how wide the frame is at each breakpoint. */
  sizes: string;
  ratio?: keyof typeof RATIO;
  /** Dark gradient under text placed on the photo. */
  scrim?: keyof typeof SCRIM;
  /** "plinth" shows a whole cut-out product photo on the light backdrop; "cover" fills the frame. */
  fit?: "cover" | "plinth";
  /** Slow zoom while an ancestor with the `group` class is hovered. */
  zoom?: boolean;
  /** Only for the main above-the-fold photo of a page. */
  preload?: boolean;
  /** Largest width to request from the image host. */
  maxWidth?: number;
  placeholderLabel?: string;
  className?: string;
  imageClassName?: string;
  /** Content on top of the photo and scrim. */
  children?: React.ReactNode;
};

/** Photo in a fixed-ratio frame: no layout shift, a placeholder without a photo, an optional scrim. */
export function MediaFrame({
  src,
  alt,
  sizes,
  ratio = "4/3",
  scrim,
  fit = "cover",
  zoom = false,
  preload = false,
  maxWidth = 1600,
  placeholderLabel,
  className,
  imageClassName,
  children,
}: MediaFrameProps) {
  const plinth = fit === "plinth" && !!src;
  return (
    <div
      className={cn(
        "isolate overflow-hidden",
        ratio !== "fill" && "relative rounded-card",
        RATIO[ratio],
        plinth ? "bg-(--plinth)" : "bg-surface",
        className,
      )}
    >
      {src ? (
        <Image
          src={imageUrl(src, maxWidth)}
          alt={alt}
          fill
          preload={preload}
          sizes={sizes}
          className={cn(
            plinth ? "object-contain mix-blend-multiply" : "object-cover",
            zoom && "transition-transform duration-700 ease-out-expo group-hover:scale-[1.04]",
            imageClassName,
          )}
        />
      ) : (
        <ImagePlaceholder label={placeholderLabel} />
      )}
      {src && scrim && <div aria-hidden="true" className={cn("absolute inset-0", SCRIM[scrim])} />}
      {children}
    </div>
  );
}
