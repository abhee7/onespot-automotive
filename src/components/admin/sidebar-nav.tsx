"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { can } from "@/lib/auth/permissions";
import { cn } from "@/lib/utils";
import { NAV_GROUPS, matchNav } from "./nav-config";

/** NextKit-style vertical navigation: bold section captions, rounded items, filled primary active state. */
export function SidebarNav({ role, onNavigate }: { role: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = matchNav(pathname)?.href;
  return (
    <nav aria-label="Admin" className="flex-1 overflow-y-auto px-6 pb-6">
      {NAV_GROUPS.map((group) => {
        const items = group.items.filter((i) => !i.permission || can(role, i.permission));
        if (!items.length) return null;
        return (
          <div key={group.label}>
            <p className="mb-1 mt-6 text-xs font-bold uppercase leading-[26px] text-text">{group.label}</p>
            <ul className="space-y-1">
              {items.map((item) => {
                const isActive = active === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-md px-3.5 py-2.5 text-[15px] font-medium text-text transition-colors",
                        isActive
                          ? "bg-brand text-white shadow-[0_8px_16px_-8px_rgb(23_80_235_/_0.6)]"
                          : "hover:bg-brand-soft hover:text-brand",
                      )}
                    >
                      <item.icon className="size-[18px] shrink-0" strokeWidth={1.75} />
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
