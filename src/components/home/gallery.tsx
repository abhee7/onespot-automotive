import Image from "next/image";
import Link from "next/link";
import { Camera } from "lucide-react";
import { Reveal } from "@/components/shared/reveal";
import { SectionHeading } from "@/components/shared/section-heading";
import { imageUrl } from "@/lib/format";
import type { ImageDTO } from "@/types";

export function Gallery({ images }: { images: ImageDTO[] }) {
  if (images.length === 0) return null;
  return (
    <section aria-label="Gallery" className="py-20 sm:py-28">
      <div className="container-x">
        <Reveal>
          <SectionHeading
            eyebrow="Gallery"
            title="From the garage"
            description="Instagram handle to be confirmed. Demonstration photography shown until Onespot's own shots are added."
            action={{ href: "/our-work", label: "More work" }}
          />
        </Reveal>
        <ul className="mt-12 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
          {images.map((img, i) => (
            <li key={`${img.url}-${i}`}>
              <Reveal delay={(i % 3) * 0.05}>
                <Link
                  href="/our-work"
                  className="group relative block aspect-square overflow-hidden rounded-sm border border-line bg-surface"
                >
                  <Image
                    src={imageUrl(img.url, 700)}
                    alt={img.alt}
                    fill
                    sizes="(min-width: 640px) 33vw, 50vw"
                    className="object-cover transition duration-700 ease-out group-hover:scale-[1.05]"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-ink/55 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Camera className="size-6" aria-hidden="true" />
                    <span className="sr-only">View our work</span>
                  </span>
                </Link>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
