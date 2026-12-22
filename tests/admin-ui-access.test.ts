// Static checks of the admin screens. Every page inside the signed-in panel must ask for its permission before it reads
// anything, and no admin screen may ship the retired sample passwords or keep a token in browser storage.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS } from "@/lib/auth/permissions";

const ROOT = path.resolve(__dirname, "..");
const PANEL = "src/app/admin/(panel)";

/** Pages any signed-in admin may open (their own account); everything else names a permission. */
const REQUIRE_USER_ALLOWED = ["settings/security/page.tsx"];

function walk(dir: string, match: (name: string) => boolean): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel, match) : match(e.name) ? [rel] : [];
  });
}
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8");
const pages = walk(PANEL, (n) => n === "page.tsx");

describe("panel pages ask for access first", () => {
  it("finds the panel pages", () => expect(pages.length).toBeGreaterThan(30));

  it.each(pages)("%s", (file) => {
    const src = read(file);
    const start = src.indexOf("export default async function");
    expect(start, "the page must be an async server component").toBeGreaterThan(-1);
    const body = src.slice(start);
    const first = body.match(/await\s+([A-Za-z_$][\w$.]*)\s*\(/);
    expect(first?.[1], "the first await must be the guard").toMatch(/^require(Permission|User)$/);

    // nothing may be read before the guard, not even a promise that is awaited later
    const before = body.slice(0, first!.index);
    expect(before).not.toMatch(/\bdb\.|\b(get|list|count|find)[A-Z]\w*\(/);

    const rel = file.slice(PANEL.length + 1);
    if (first![1] === "requireUser") expect(REQUIRE_USER_ALLOWED, `${rel} may not use requireUser`).toContain(rel);
    else {
      const perm = body.slice(first!.index).match(/requirePermission\(\s*"([^"]+)"\s*\)/)?.[1];
      expect(ALL_PERMISSIONS as string[]).toContain(perm);
    }
  });

  it("the requireUser list has no stale entries", () => {
    for (const rel of REQUIRE_USER_ALLOWED) expect(pages).toContain(`${PANEL}/${rel}`);
  });

  it("no panel page checks a role by name", () => {
    for (const file of pages) expect(read(file), file).not.toMatch(/role\s*[!=]==\s*"[A-Z_]+"/);
  });
});

describe("admin screens carry no secrets", () => {
  const files = [...walk("src/components/admin", (n) => /\.tsx?$/.test(n)), ...walk("src/app/admin", (n) => /\.tsx?$/.test(n))];
  // the retired sample passwords, assembled here so this file does not contain them in one piece
  const retired = ["OnespotDemo", "OnespotStaff"].map((p) => `${p}@2026`.toLowerCase());

  it.each(files)("%s", (file) => {
    const src = read(file);
    for (const p of retired) expect(src.toLowerCase().includes(p), `${file} contains a retired sample password`).toBe(false);
    if (/^\s*["']use client["']/.test(src)) {
      expect(src, `${file} uses browser storage`).not.toMatch(/\b(localStorage|sessionStorage)\b/);
      // the theme cookie is fine; a session or token cookie must only ever be set by the server (httpOnly)
      expect(src, `${file} writes a session cookie from the browser`).not.toMatch(/document\.cookie\s*=[^;\n]*(session|token|auth)/i);
    }
  });
});
