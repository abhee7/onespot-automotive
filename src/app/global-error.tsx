"use client";

// Shown only when the root layout itself fails, so it renders its own document. Inline styles on purpose: it must not
// depend on the stylesheet or fonts the failed layout would have loaded.
import { useEffect } from "react";
import { captureClientFailure } from "@/lib/monitoring/capture";

const button = {
  display: "inline-block",
  padding: "12px 24px",
  font: "600 14px/1 system-ui, sans-serif",
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  textDecoration: "none",
  cursor: "pointer",
} as const;

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    captureClientFailure("global-error-screen", error);
  }, [error]);
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <html lang="en-IN">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#111111", color: "#f5f5f5", font: "16px/1.6 system-ui, sans-serif" }}>
        <title>Something went wrong | Onespot Automotive</title>
        <main style={{ maxWidth: 560, padding: "96px 24px", textAlign: "center" }}>
          <p style={{ margin: 0, fontSize: 12, letterSpacing: "0.2em", textTransform: "uppercase", color: "#a3a3a3" }}>Something went wrong</p>
          <h1 style={{ margin: "24px 0 0", fontSize: 44, lineHeight: 1.1, textTransform: "uppercase" }}>Engine stalled.</h1>
          <p style={{ marginTop: 24, color: "#a3a3a3" }}>
            The site hit an unexpected problem. Please try again in a moment. If it keeps happening, call or message us and we
            will help with your order.
          </p>
          {digest ? <p style={{ marginTop: 12, fontFamily: "monospace", fontSize: 12, color: "#a3a3a3" }}>Ref: {digest}</p> : null}
          <div style={{ marginTop: 40, display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
            <button type="button" onClick={() => retry()} style={{ ...button, border: 0, background: "#ff6b24", color: "#111111" }}>
              Try again
            </button>
            {/* a plain link: a full page load, not client navigation through the layout that just failed */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ ...button, border: "1px solid #303030", color: "#f5f5f5" }}>
              Home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
