"use client";

import { usePathname } from "next/navigation";
import { Toaster } from "@/components/ui/sonner";

/** Storefront messages show at the top, clear of the cart drawer and the mobile checkout bar. The admin keeps bottom-right. */
export function AppToaster() {
  const admin = usePathname().startsWith("/admin");
  return (
    <Toaster
      position={admin ? "bottom-right" : "top-center"}
      {...(admin ? {} : { offset: 96, mobileOffset: { top: 80 } })}
      theme="dark"
      richColors
      closeButton
    />
  );
}