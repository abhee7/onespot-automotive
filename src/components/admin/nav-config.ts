import {
  Bike,
  Copy,
  Cpu,
  Fuel,
  History,
  Image as ImageIcon,
  Images,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  MessageSquare,
  Package,
  PackageSearch,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Star,
  Tag,
  Users,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Permission } from "@/lib/auth/permissions";

/** `permission` is the one the page itself checks; the item is hidden without it. Null: every signed-in admin. */
export type NavItem = { href: string; label: string; icon: LucideIcon; permission: Permission | null };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/admin", label: "Overview", icon: LayoutDashboard, permission: "dashboard.view" }],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: Package, permission: "products.view" },
      { href: "/admin/catalogue", label: "Catalogue import", icon: PackageSearch, permission: "catalogue.view" },
      { href: "/admin/categories", label: "Categories", icon: Layers, permission: "taxonomy.edit" },
      { href: "/admin/brands", label: "Brands", icon: Tag, permission: "taxonomy.edit" },
      { href: "/admin/motorcycles", label: "Motorcycles", icon: Bike, permission: "taxonomy.edit" },
      { href: "/admin/inventory", label: "Inventory", icon: Warehouse, permission: "inventory.view" },
    ],
  },
  {
    label: "ECU & Fuel Management",
    items: [
      { href: "/admin/powertronic", label: "PowerTRONIC", icon: Cpu, permission: "catalogue.view" },
      { href: "/admin/fuelx", label: "FuelX", icon: Fuel, permission: "catalogue.view" },
      { href: "/admin/fuelx/images", label: "Official images", icon: Images, permission: "catalogue.view" },
      { href: "/admin/fuelx/duplicates", label: "Duplicates", icon: Copy, permission: "catalogue.view" },
      { href: "/admin/fuelx/history", label: "Import history", icon: History, permission: "catalogue.view" },
    ],
  },
  {
    label: "Sales",
    items: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingCart, permission: "orders.view" },
      { href: "/admin/customers", label: "Customers", icon: Users, permission: "customers.view" },
      { href: "/admin/enquiries", label: "Enquiries", icon: MessageSquare, permission: "enquiries.manage" },
      { href: "/admin/complaints", label: "Problem reports", icon: LifeBuoy, permission: "complaints.view" },
    ],
  },
  {
    label: "Content",
    items: [
      { href: "/admin/modifications", label: "Modifications", icon: Wrench, permission: "content.edit" },
      { href: "/admin/reviews", label: "Reviews", icon: Star, permission: "reviews.manage" },
      { href: "/admin/media", label: "Media library", icon: ImageIcon, permission: "media.view" },
    ],
  },
  {
    label: "System",
    items: [
      { href: "/admin/settings", label: "Settings", icon: Settings, permission: "settings.edit" },
      { href: "/admin/settings/security", label: "Security", icon: ShieldCheck, permission: null },
    ],
  },
];

export const ALL_NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Longest-prefix match so /admin/products/motorcycles doesn't also highlight Products. */
export function matchNav(pathname: string): NavItem | undefined {
  return ALL_NAV.filter((n) => (n.href === "/admin" ? pathname === "/admin" : pathname === n.href || pathname.startsWith(n.href + "/"))).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
}
