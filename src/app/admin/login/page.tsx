import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { LogoBadge } from "@/components/brand/logo";
import { getCurrentUser } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

/**
 * The demo-credentials box is for local demos only. Hidden in production builds unless
 * SHOW_DEMO_CREDENTIALS=true is set explicitly (it can also be forced off locally with "false").
 */
function showDemoCredentials(): boolean {
  const flag = process.env.SHOW_DEMO_CREDENTIALS;
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  const sp = await searchParams;
  const nextRaw = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  const next = nextRaw && nextRaw.startsWith("/admin") && !nextRaw.startsWith("//") ? nextRaw : undefined;

  const user = await getCurrentUser();
  if (user) redirect(next ?? "/admin");

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoBadge size={96} priority className="mb-4 shadow-[var(--admin-shadow)] ring-1 ring-line" />
          <p className="font-heading text-2xl font-bold uppercase tracking-tight">
            Onespot<span className="text-brand">.</span> Admin
          </p>
          <p className="mt-1 text-sm text-text-muted">Sign in to manage the store</p>
        </div>
        <div className="rounded-xl bg-card shadow-[var(--admin-shadow)] p-6">
          <LoginForm next={next} />
        </div>
        {showDemoCredentials() && (
        <div className="mt-4 rounded-md border border-brand/30 bg-brand/5 p-4 text-sm">
          <p className="font-heading text-xs font-semibold uppercase tracking-[0.14em] text-brand">Demo access</p>
          <p className="mt-1 text-xs text-text-muted">This is a demo build. Use these sample accounts to explore the dashboard.</p>
          <dl className="mt-3 space-y-2 text-xs">
            <div>
              <dt className="text-text-muted">Admin (full access)</dt>
              <dd className="font-mono">admin@onespot.demo / OnespotDemo@2026</dd>
            </div>
            <div>
              <dt className="text-text-muted">Staff (no Settings)</dt>
              <dd className="font-mono">staff@onespot.demo / OnespotStaff@2026</dd>
            </div>
          </dl>
        </div>
        )}
        <p className="mt-5 text-center text-xs text-text-muted">
          <Link href="/" className="hover:text-foreground">
            ← Back to store
          </Link>
        </p>
      </div>
    </div>
  );
}
