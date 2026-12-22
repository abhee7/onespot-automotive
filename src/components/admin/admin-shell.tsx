"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { ChevronDown, ExternalLink, LogOut, Menu, Moon, ShieldCheck, Sun } from "lucide-react";
import { logoutAction } from "@/actions/admin/auth";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { LogoBadge } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAdminTheme } from "./admin-theme";
import { matchNav } from "./nav-config";
import { SidebarNav } from "./sidebar-nav";

type ShellUser = { name: string; email: string; role: string };

const roleLabel = (role: string) => ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role;

const initialsOf = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

function Brand() {
  return (
    <Link href="/admin" className="flex h-[70px] shrink-0 items-center gap-2.5 px-6" aria-label="Onespot admin — overview">
      <LogoBadge size={40} className="shadow-[var(--admin-shadow)] ring-1 ring-line" />
      <span className="leading-tight">
        <span className="block text-lg font-extrabold tracking-tight text-text">Onespot</span>
        <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-text-muted">Admin panel</span>
      </span>
    </Link>
  );
}

/** NextKit-style profile box pinned to the bottom of the sidebar. */
function SidebarProfile({ user }: { user: ShellUser }) {
  const [pending, start] = useTransition();
  return (
    <div className="mx-6 mb-6 mt-2 flex items-center gap-3 rounded-xl bg-brand-soft p-3.5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">{initialsOf(user.name)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-text">{user.name}</p>
        <p className="text-xs text-text-muted">{roleLabel(user.role)}</p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Log out"
        disabled={pending}
        className="text-brand hover:bg-brand hover:text-white"
        onClick={() => start(() => logoutAction())}
      >
        <LogOut />
      </Button>
    </div>
  );
}

function titleFor(pathname: string): string {
  const item = matchNav(pathname);
  const label = item?.label ?? "Admin";
  if (!item || pathname === item.href) return label;
  if (pathname.endsWith("/new")) return `${label} · New`;
  return `${label} · Details`;
}

export function AdminShell({ user, demo, children }: { user: ShellUser; demo: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const { mode, toggle } = useAdminTheme();

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-[270px] shrink-0 flex-col border-r border-sidebar-border bg-sidebar xl:flex">
        <Brand />
        <SidebarNav role={user.role} />
        <SidebarProfile user={user} />
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="flex w-[270px] flex-col border-sidebar-border bg-sidebar p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Admin navigation</SheetTitle>
          <SheetDescription className="sr-only">Navigate between admin sections</SheetDescription>
          <Brand />
          <SidebarNav role={user.role} onNavigate={() => setOpen(false)} />
          <SidebarProfile user={user} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[70px] items-center gap-3 bg-surface/95 px-4 shadow-[var(--admin-shadow)] backdrop-blur md:px-[30px]">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full text-text hover:bg-brand-soft hover:text-brand xl:hidden"
            aria-label="Open navigation"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </Button>
          <h1 className="min-w-0 truncate text-lg font-semibold text-text">{titleFor(pathname)}</h1>
          {demo && (
            <Badge className="hidden rounded-full border-0 bg-brand-soft px-2.5 text-[11px] font-semibold tracking-wide text-brand sm:inline-flex">
              Demo checkout
            </Badge>
          )}
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full text-text hover:bg-brand-soft hover:text-brand"
              aria-label={mode === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              onClick={toggle}
            >
              {mode === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button asChild variant="brand" size="sm" className="hidden sm:inline-flex">
              <Link href="/" target="_blank" rel="noopener">
                View store <ExternalLink />
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-10 gap-2 rounded-full px-1.5 hover:bg-brand-soft" aria-label="Account menu">
                  <span className="flex size-8 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{initialsOf(user.name)}</span>
                  <ChevronDown className="size-3.5 text-text-muted" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 rounded-xl border-0 p-2 shadow-[var(--admin-shadow)]">
                <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">{initialsOf(user.name)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">{user.name}</span>
                    <span className="block truncate text-xs font-normal text-text-muted">{user.email}</span>
                    <span className="mt-0.5 block text-[11px] font-semibold uppercase tracking-wide text-brand">{roleLabel(user.role)}</span>
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/admin/settings/security">
                    <ShieldCheck /> Security and password
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="sm:hidden">
                  <Link href="/" target="_blank" rel="noopener">
                    <ExternalLink /> View store
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem disabled={pending} onSelect={() => start(() => logoutAction())}>
                  <LogOut /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-[30px]">
          {children}
          <p className="mt-10 text-center text-xs text-text-muted">Onespot Automotive admin · online payments are not connected yet.</p>
        </main>
      </div>
    </div>
  );
}
