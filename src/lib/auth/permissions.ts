// One permission map for the whole admin. Pure data: shared by server guards and by the UI (which only uses it to hide
// what the server would refuse anyway). Anything not listed for a role is denied.
import type { Role } from "@/generated/prisma/enums";
import { REQUIRE_MFA } from "./mfa-policy";

export const PERMISSIONS = {
  "dashboard.view": "See the admin overview",
  "dashboard.finance": "See order values and sales totals",
  "products.view": "See products",
  "products.content": "Edit product names, descriptions, images and specifications",
  "products.edit": "Create products and edit every product detail",
  "products.price": "Change prices",
  "products.publish": "Publish or hide products",
  "products.delete": "Delete products",
  "taxonomy.edit": "Manage brands, categories and motorcycles",
  "inventory.view": "See stock and stock history",
  "inventory.edit": "Change stock",
  "orders.view": "See orders",
  "orders.update": "Change order status",
  "payments.record": "Record an offline payment as received",
  "payments.refund": "Record a refund",
  "customers.view": "See customer details",
  "customers.edit": "Edit customer details",
  "enquiries.manage": "Handle enquiries",
  "complaints.view": "See order problem reports and the customer's photos and videos",
  "complaints.manage": "Add notes to problem reports and change their status",
  "complaints.decide": "Approve or reject a problem report and choose the resolution",
  "reviews.manage": "Approve, hide or delete reviews",
  "media.view": "See the media library",
  "media.upload": "Upload images",
  "media.delete": "Delete images",
  "content.edit": "Manage website content and modification projects",
  "catalogue.view": "See the supplier catalogue, PowerTRONIC and FuelX screens",
  "catalogue.edit": "Edit fitments, matches and drafts",
  "catalogue.approve": "Verify fitments, approve prices and publish catalogue listings",
  "catalogue.import": "Import and sync catalogues",
  "catalogue.export": "Download catalogue files",
  "settings.edit": "Change store settings",
  "settings.payments": "Change how orders and payment are taken",
  "security.users": "Manage administrator accounts and roles",
  "security.policy": "Change security settings",
  "security.audit": "Read the audit log",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

const SUPER_ONLY: readonly Permission[] = ["security.users", "security.policy", "security.audit"];

const ADMIN: readonly Permission[] = ALL_PERMISSIONS.filter((p) => !SUPER_ONLY.includes(p));

/** The original staff role: what STAFF could do before roles were split. Give people a narrower role when you can. */
const STAFF: readonly Permission[] = [
  "dashboard.view",
  "dashboard.finance",
  "products.view",
  "products.content",
  "products.edit",
  "products.price",
  "products.publish",
  "taxonomy.edit",
  "inventory.view",
  "inventory.edit",
  "orders.view",
  "orders.update",
  "payments.record",
  "customers.view",
  "customers.edit",
  "enquiries.manage",
  "complaints.view",
  "complaints.manage",
  "reviews.manage",
  "media.view",
  "media.upload",
  "content.edit",
  "catalogue.view",
  "catalogue.edit",
  "catalogue.export",
];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS,
  ADMIN,
  STAFF,
  INVENTORY_MANAGER: ["dashboard.view", "products.view", "inventory.view", "inventory.edit"],
  ORDER_MANAGER: ["dashboard.view", "dashboard.finance", "products.view", "inventory.view", "orders.view", "orders.update", "payments.record", "customers.view", "complaints.view", "complaints.manage"],
  CONTENT_MANAGER: ["dashboard.view", "products.view", "products.content", "media.view", "media.upload", "content.edit", "reviews.manage"],
  SUPPORT: ["dashboard.view", "products.view", "orders.view", "customers.view", "enquiries.manage", "complaints.view", "complaints.manage"],
  CUSTOMER: [],
};

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  STAFF: "Staff (general)",
  INVENTORY_MANAGER: "Inventory Manager",
  ORDER_MANAGER: "Order Manager",
  CONTENT_MANAGER: "Content Manager",
  SUPPORT: "Support Staff",
  CUSTOMER: "Customer",
};

/** Roles that may sign in to the admin, in order of privilege. */
export const ADMIN_ROLES = ["SUPER_ADMIN", "ADMIN", "STAFF", "INVENTORY_MANAGER", "ORDER_MANAGER", "CONTENT_MANAGER", "SUPPORT"] as const satisfies readonly Role[];
export type AdminRole = (typeof ADMIN_ROLES)[number];

export function isAdminRole(role: unknown): role is AdminRole {
  return typeof role === "string" && (ADMIN_ROLES as readonly string[]).includes(role);
}

export function can(role: Role | string | null | undefined, permission: Permission): boolean {
  if (!role || !Object.hasOwn(ROLE_PERMISSIONS, role)) return false;
  return ROLE_PERMISSIONS[role as Role].includes(permission);
}

// Who must use a second factor when the shop requires it (./mfa-policy.ts): anyone who can read customer or money data, or change accounts.
const NEEDS_MFA: readonly Permission[] = ["customers.view", "orders.view", "complaints.view", "dashboard.finance", "settings.payments", "security.users"];

export function mfaRequired(role: Role | string): boolean {
  return REQUIRE_MFA && NEEDS_MFA.some((p) => can(role, p));
}
