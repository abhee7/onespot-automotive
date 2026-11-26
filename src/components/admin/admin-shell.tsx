"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { ChevronDown, ExternalLink, LogOut, Menu } from "lucide-react";
import { logoutAction } from "@/actions/admin/auth";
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
import { matchNav } from "./nav-config";
import { SidebarNav } from "./sidebar-nav";

type ShellUser = { name: string; email: string; role: string };

function Brand() {
  return (
    <Link href="/admin" className="flex h-14 shrink-0 items-center gap-2 border-b border-sidebar-border px-5">
      <span className="font-heading text-lg font-bold uppercase tracking-tight">
        Onespot<span className="text-brand">.</span>
      </span>
      <span className="rounded-sm border border-line px-1.5 py-0.5 font-heading text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">Admin</span>
    </Link>
  );
}

function titleFor(pathname: string): string {
  const item = matchNav(pathname);
  const label = item?.label ?? "Admin";
  if (!item || pathname === item.href) return label;
  if (pathname.endsWith("/new")) return `${label} · New`;
  return `${label} · Details`;
}

export function AdminShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <Brand />
        <SidebarNav role={user.role} />
        <p className="border-t border-sidebar-border px-5 py-3 text-[11px] leading-snug text-text-muted">Demo build. All data is sample data for presentation.</p>
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-64 border-sidebar-border bg-sidebar p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Admin navigation</SheetTitle>
          <SheetDescription className="sr-only">Navigate between admin sections</SheetDescription>
          <Brand />
          <SidebarNav role={user.role} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur md:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setOpen(true)}>
            <Menu />
          </Button>
          <h1 className="min-w-0 truncate font-heading text-base font-semibold tracking-tight">{titleFor(pathname)}</h1>
          <Badge variant="outline" className="hidden border-brand/40 bg-brand/10 font-heading tracking-wider text-brand sm:inline-flex">
            DEMO DATA
          </Badge>
          <div className="ml-auto flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/" target="_blank" rel="noopener">
                View store <ExternalLink />
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-9 gap-2 px-2" aria-label="Account menu">
                  <span className="flex size-6 items-center justify-center rounded-full bg-brand font-heading text-[11px] font-bold text-ink">{initials}</span>
                  <span className="hidden max-w-32 truncate text-sm sm:inline">{user.name}</span>
                  <ChevronDown className="size-3.5 text-text-muted" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuLabel className="space-y-0.5">
                  <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
                  <p className="truncate text-xs font-normal text-text-muted">{user.email}</p>
                  <Badge variant="secondary" className="mt-1">
                    {user.role}
                  </Badge>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem disabled={pending} onSelect={() => start(() => logoutAction())}>
                  <LogOut /> Log out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
