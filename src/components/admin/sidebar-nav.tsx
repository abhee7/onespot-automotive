"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAV_GROUPS, matchNav } from "./nav-config";

export function SidebarNav({ role, onNavigate }: { role: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = matchNav(pathname)?.href;
  return (
    <nav aria-label="Admin" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV_GROUPS.map((group) => {
        const items = group.items.filter((i) => !i.adminOnly || role === "ADMIN");
        if (!items.length) return null;
        return (
          <div key={group.label}>
            <p className="mb-1.5 px-2 font-heading text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted/70">{group.label}</p>
            <ul className="space-y-0.5">
              {items.map((item) => {
                const isActive = active === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "relative flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm text-text-muted transition-colors hover:bg-sidebar-accent hover:text-white",
                        isActive && "bg-sidebar-accent font-medium text-white",
                      )}
                    >
                      {isActive && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand" aria-hidden />}
                      <item.icon className={cn("size-4 shrink-0", isActive && "text-brand")} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
