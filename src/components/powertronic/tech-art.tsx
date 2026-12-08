import { cn } from "@/lib/utils";

// Decorative, abstract line work for the PowerTRONIC pages. Deliberately NOT a product render and carries no data.

/** Fine engineering grid used as a section background. */
export function TechGrid({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 -z-10 opacity-[0.35] [background-image:linear-gradient(to_right,rgb(255_255_255/0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.06)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_top_right,black_20%,transparent_75%)]",
        className,
      )}
    />
  );
}

/** Abstract map-style mesh: a perspective grid with one orange trace. */
export function MapMesh({ className }: { className?: string }) {
  const cols = 12;
  const rows = 9;
  const w = 560;
  const h = 420;
  // simple perspective: rows get wider towards the viewer
  const pt = (c: number, r: number) => {
    const t = r / (rows - 1);
    const spread = 0.55 + 0.45 * t;
    const x = w / 2 + (c / (cols - 1) - 0.5) * w * spread;
    const lift = Math.sin((c / (cols - 1)) * Math.PI * 0.9 + 0.2) * (1 - t) * 70 + Math.sin((r / (rows - 1)) * Math.PI) * 18;
    const y = 60 + t * (h - 90) - lift;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as const;
  };
  const rowPaths = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => pt(c, r))
      .map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`)
      .join(" "),
  );
  const colPaths = Array.from({ length: cols }, (_, c) =>
    Array.from({ length: rows }, (_, r) => pt(c, r))
      .map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`)
      .join(" "),
  );
  const trace = rowPaths[3];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false" className={cn("h-auto w-full", className)} fill="none">
      <g stroke="rgb(255 255 255 / 0.14)" strokeWidth="1">
        {rowPaths.map((d, i) => (
          <path key={`r${i}`} d={d} />
        ))}
        {colPaths.map((d, i) => (
          <path key={`c${i}`} d={d} />
        ))}
      </g>
      <path d={trace} stroke="var(--brand)" strokeWidth="2.5" strokeLinecap="round" className="drop-shadow-[0_0_10px_rgb(255_107_36/0.55)]" />
      {Array.from({ length: cols }, (_, c) => {
        const [x, y] = pt(c, 3);
        return <circle key={c} cx={x} cy={y} r={c % 3 === 0 ? 3.5 : 2} fill="var(--brand)" />;
      })}
      <g stroke="rgb(255 255 255 / 0.35)" strokeWidth="1">
        <path d={`M20 ${h - 10} H${w - 20}`} />
        {Array.from({ length: 23 }, (_, i) => (
          <path key={i} d={`M${20 + i * ((w - 40) / 22)} ${h - 10} v${i % 5 === 0 ? -10 : -5}`} />
        ))}
      </g>
    </svg>
  );
}
