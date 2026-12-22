"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// Polling counts as activity for the server session, so stop after this long without input. Otherwise an
// unattended dashboard would never reach the 45 minute idle sign-out.
const IDLE_MS = 15 * 60_000;
const ACTIVITY = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

type Signal = {
  /** A number that grows when something new arrives (e.g. total orders). */
  value: number;
  /** Toast text when it grows; `{n}` is replaced by how many arrived. */
  message: string;
};

/**
 * "Live" auto-refresh for admin pages (demo-friendly): re-fetches the server component data every
 * `intervalSec` seconds with router.refresh(), which keeps client state (filters, scroll) intact.
 * Skips a tick while the tab is hidden, a dialog/sheet is open, or the user is typing, and shows a
 * toast when a watched count increases (new order / enquiry from the storefront). Stops after 15 minutes without
 * pointer or keyboard input and starts again on the next input.
 */
export function AutoRefresh({ intervalSec = 10, signals = [] }: { intervalSec?: number; signals?: Signal[] }) {
  const router = useRouter();
  // Keep the latest router in a ref so the polling interval is created once per pause/resume
  // (the 1s "updated Xs ago" ticker re-renders this component every second).
  const routerRef = useRef(router);
  useEffect(() => {
    routerRef.current = router;
  }, [router]);
  const [paused, setPaused] = useState(false);
  const [lastAt, setLastAt] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const [idle, setIdle] = useState(false);
  const lastInput = useRef(0);
  const idleRef = useRef(false);

  useEffect(() => {
    lastInput.current = Date.now();
    let last = 0;
    const onInput = () => {
      const t = Date.now();
      if (t - last < 1000) return;
      last = t;
      lastInput.current = t;
      if (idleRef.current) {
        idleRef.current = false;
        setIdle(false);
        startRefresh(() => routerRef.current.refresh());
        setLastAt(t);
      }
    };
    for (const e of ACTIVITY) window.addEventListener(e, onInput, { passive: true });
    return () => {
      for (const e of ACTIVITY) window.removeEventListener(e, onInput);
    };
  }, []);

  // Announce increases in watched counts (skips the first render).
  const prev = useRef<number[] | null>(null);
  const values = signals.map((s) => s.value);
  const key = values.join("|");
  useEffect(() => {
    const current = key ? key.split("|").map(Number) : [];
    if (prev.current) {
      current.forEach((v, i) => {
        const before = prev.current?.[i];
        if (before != null && v > before) {
          const n = v - before;
          toast.success(signals[i]?.message.replace("{n}", String(n)) ?? "New activity", { duration: 6000 });
        }
      });
    }
    prev.current = current;
    // signals' messages are static per page; `key` captures the values
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      if (Date.now() - lastInput.current > IDLE_MS) {
        if (!idleRef.current) {
          idleRef.current = true;
          setIdle(true);
        }
        return;
      }
      if (document.hidden) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el as HTMLElement).isContentEditable)) return;
      startRefresh(() => routerRef.current.refresh());
      setLastAt(Date.now());
    }, intervalSec * 1000);
    return () => clearInterval(id);
  }, [paused, intervalSec]);

  const ago = lastAt && now ? Math.max(0, Math.round((now - lastAt) / 1000)) : null;
  const stopped = paused || idle;

  return (
    <div className="flex items-center gap-1.5 rounded-full bg-surface py-1 pl-3 pr-1 text-xs shadow-[var(--admin-shadow)]" aria-live="polite">
      <span className="relative flex size-2" aria-hidden="true">
        {!stopped && <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />}
        <span className={cn("relative inline-flex size-2 rounded-full", stopped ? "bg-text-muted" : "bg-success")} />
      </span>
      <span className="font-semibold text-text">{paused ? "Paused" : idle ? "Idle" : "Live"}</span>
      <span className="hidden text-text-muted sm:inline">
        {paused ? "auto-refresh off" : idle ? "resumes when you are back" : ago == null ? `every ${intervalSec}s` : `updated ${ago}s ago`}
      </span>
      <button
        type="button"
        onClick={() => startRefresh(() => router.refresh())}
        className="ml-1 flex size-7 items-center justify-center rounded-full text-text-muted hover:bg-brand-soft hover:text-brand"
        aria-label="Refresh now"
        title="Refresh now"
      >
        <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
      </button>
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        className="flex size-7 items-center justify-center rounded-full text-text-muted hover:bg-brand-soft hover:text-brand"
        aria-label={paused ? "Resume auto-refresh" : "Pause auto-refresh"}
        title={paused ? "Resume auto-refresh" : "Pause auto-refresh"}
      >
        {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
      </button>
    </div>
  );
}
