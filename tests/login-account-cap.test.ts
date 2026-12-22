// Pentest F3: guesses spread over many addresses used to be slowed down only. Past the hard cap they are refused,
// before the password is even checked, and the first refusal raises an alert.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ accountCount: 0, audits: [] as { action: string; summary?: string }[], passwordChecks: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => fn() }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("@/lib/audit", () => ({ audit: async (e: { action: string; summary?: string }) => void h.audits.push(e) }));
vi.mock("@/lib/auth/passwords", () => ({
  checkPassword: async () => {
    h.passwordChecks++;
    return false;
  },
}));
vi.mock("@/lib/auth/guards", () => ({ getAuthState: vi.fn(), requireUser: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ endSession: vi.fn(), markReauthenticated: vi.fn(), startSession: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique: async () => null } } }));
vi.mock("@/lib/email", () => ({ emailConfigured: () => false, sendEmail: vi.fn() }));
vi.mock("@/lib/request-meta", () => ({ requestMeta: async () => ({ ip: "local", userAgent: "test", requestId: "r" }) }));
vi.mock("@/lib/site", () => ({ absoluteUrl: (p: string) => p }));
vi.mock("@/services/admin/security", () => ({}));
vi.mock("@/lib/rate-limit", () => ({
  clientIp: async () => "203.0.113.9",
  limitKey: (scope: string) => scope,
  clearLimit: vi.fn(),
  // a fresh address every time: only the per-account counter grows
  hitLimit: async (key: string, max: number) => {
    if (key !== "login-account") return { limited: false, count: 1, retryAfterSec: 0 };
    h.accountCount++;
    return { limited: h.accountCount > max, count: h.accountCount, retryAfterSec: 1800 };
  },
}));

const { loginAction } = await import("@/actions/admin/auth");

describe("per-account sign-in cap", () => {
  beforeEach(() => {
    h.audits = [];
    h.passwordChecks = 0;
  });

  it("refuses attempts past 60 an hour without checking the password, and alerts once", async () => {
    h.accountCount = 60; // the next attempt is the 61st this hour
    const r = await loginAction({ email: "owner@example.com", password: "whatever-guess-1" });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Too many attempts") });
    expect(h.passwordChecks).toBe(0);
    expect(h.audits.filter((a) => a.action === "LOGIN_ATTACK")).toHaveLength(1);

    const again = await loginAction({ email: "owner@example.com", password: "whatever-guess-2" });
    expect(again).toMatchObject({ ok: false, error: expect.stringContaining("Too many attempts") });
    expect(h.audits.filter((a) => a.action === "LOGIN_ATTACK")).toHaveLength(1);
  });

  it("below the cap the password is still checked (slowed down, not refused)", async () => {
    h.accountCount = 20; // 21st attempt: slowed by 250 ms
    const r = await loginAction({ email: "owner@example.com", password: "whatever-guess-3" });
    expect(r).toMatchObject({ ok: false, error: "Invalid email or password." });
    expect(h.passwordChecks).toBe(1);
  });
});
