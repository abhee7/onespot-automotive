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
  MessageSquare,
  Package,
  PackageSearch,
  Settings,
  ShoppingCart,
  Star,
  Tag,
  Users,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/admin", label: "Overview", icon: LayoutDashboard }],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: Package },
      { href: "/admin/catalogue", label: "Catalogue import", icon: PackageSearch },
      { href: "/admin/categories", label: "Categories", icon: Layers },
      { href: "/admin/brands", label: "Brands", icon: Tag },
      { href: "/admin/motorcycles", label: "Motorcycles", icon: Bike },
      { href: "/admin/inventory", label: "Inventory", icon: Warehouse },
    ],
  },
  {
    label: "ECU & Fuel Management",
    items: [
      { href: "/admin/powertronic", label: "PowerTRONIC", icon: Cpu },
      { href: "/admin/fuelx", label: "FuelX", icon: Fuel },
      { href: "/admin/fuelx/images", label: "Official images", icon: Images },
      { href: "/admin/fuelx/duplicates", label: "Duplicates", icon: Copy },
      { href: "/admin/fuelx/history", label: "Import history", icon: History },
    ],
  },
  {
    label: "Sales",
    items: [
      { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
      { href: "/admin/customers", label: "Customers", icon: Users },
      { href: "/admin/enquiries", label: "Enquiries", icon: MessageSquare },
    ],
  },
  {
    label: "Content",
    items: [
      { href: "/admin/modifications", label: "Modifications", icon: Wrench },
      { href: "/admin/reviews", label: "Reviews", icon: Star },
      { href: "/admin/media", label: "Media library", icon: ImageIcon },
    ],
  },
  {
    label: "System",
    items: [{ href: "/admin/settings", label: "Settings", icon: Settings, adminOnly: true }],
  },
];

export const ALL_NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Longest-prefix match so /admin/products/motorcycles doesn't also highlight Products. */
export function matchNav(pathname: string): NavItem | undefined {
  return ALL_NAV.filter((n) => (n.href === "/admin" ? pathname === "/admin" : pathname === n.href || pathname.startsWith(n.href + "/"))).sort(
    (a, b) => b.href.length - a.href.length,
  )[0];
}

