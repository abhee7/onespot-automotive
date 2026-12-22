import Link from "next/link";
import { LogoBadge } from "@/components/brand/logo";

/** Page frame shared by every screen before the admin panel: sign in, second factor, reset password. */
export function AuthCard({ subtitle, children, footer }: { subtitle: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoBadge size={96} priority className="mb-4 shadow-[var(--admin-shadow)] ring-1 ring-line" />
          <p className="font-heading text-2xl font-bold uppercase tracking-tight">
            Onespot<span className="text-brand">.</span> Admin
          </p>
          <h1 className="mt-1 text-sm text-text-muted">{subtitle}</h1>
        </div>
        <div className="rounded-xl bg-card p-6 shadow-[var(--admin-shadow)]">{children}</div>
        <div className="mt-5 text-center text-xs text-text-muted">
          {footer ?? (
            <Link href="/" className="hover:text-foreground">
              ← Back to store
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-sm border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
      {children}
    </p>
  );
}

export const CODE_INPUT = { inputMode: "numeric", autoComplete: "one-time-code", autoCapitalize: "none", autoCorrect: "off", spellCheck: false, maxLength: 20 } as const;
