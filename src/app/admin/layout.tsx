import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { cookies } from "next/headers";
import { AdminThemeRoot } from "@/components/admin/admin-theme";
import { ADMIN_THEME_COOKIE } from "@/components/admin/admin-theme-config";

// NextKit admin typography
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-admin", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Onespot Admin" },
  robots: { index: false, follow: false },
};

export default async function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  const mode = (await cookies()).get(ADMIN_THEME_COOKIE)?.value === "dark" ? "dark" : "light";
  return (
    <AdminThemeRoot initialMode={mode} fontClass={jakarta.variable}>
      {children}
    </AdminThemeRoot>
  );
}
