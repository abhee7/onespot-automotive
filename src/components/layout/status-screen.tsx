import Image from "next/image";
import { imageUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

const PHOTO = "https://images.unsplash.com/photo-1552306062-29a5560e1c31";

type StatusScreenProps = {
  eyebrow: string;
  title: string;
  text: string;
  /** Buttons. */
  children: React.ReactNode;
  /** Extra line under the text, e.g. an error reference. */
  note?: React.ReactNode;
  /** Above the text, e.g. the logo on pages without the shop header. */
  top?: React.ReactNode;
  className?: string;
};

/** "Page not found" and "something went wrong": a night-ride photo, one plain sentence and a way on. Works on the server and in the error boundary. */
export function StatusScreen({ eyebrow, title, text, children, note, top, className }: StatusScreenProps) {
  return (
    <section aria-labelledby="status-title" className={cn("relative isolate flex flex-1 flex-col overflow-hidden bg-ink", className)}>
      {/* as in the homepage hero: moved right on larger screens, so the rider is clear of the text */}
      <div className="absolute inset-y-0 left-0 -z-20 w-full overflow-hidden md:left-[22%]">
        <Image
          src={imageUrl(PHOTO, 2000)}
          alt=""
          fill
          preload
          sizes="(max-width: 767px) 220vw, 100vw"
          className="animate-settle object-cover object-[42%_center] md:object-center"
        />
      </div>
      <div aria-hidden="true" className="absolute inset-y-0 left-[calc(22%-2px)] -z-10 hidden w-2/5 bg-gradient-to-r from-ink from-3% to-transparent md:block" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/55 to-ink/40 md:via-ink/15 md:to-ink/20" />
      <div className="container-x flex flex-1 flex-col">
        {top && <div className="pt-6">{top}</div>}
        <div className="mt-auto max-w-2xl animate-rise pb-14 pt-32 sm:pb-20 lg:pb-24">
          <p className="eyebrow">{eyebrow}</p>
          <h1 id="status-title" className="display type-h1 mt-5">
            {title}
          </h1>
          <p className="type-lead mt-5 max-w-xl text-white/85">{text}</p>
          {note}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{children}</div>
        </div>
      </div>
    </section>
  );
}
