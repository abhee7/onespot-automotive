import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { AppToaster } from "@/components/layout/app-toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { siteUrl } from "@/lib/site";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "Onespot Automotive — Motorcycle Accessories & Modifications, Pune",
    template: "%s | Onespot Automotive",
  },
  description:
    "Premium motorcycle accessories and precision modifications in Pune. Helmets, riding gear, crash protection, exhausts, touring and lighting — built for riders, made for the road.",
  keywords: [
    "motorcycle accessories Pune",
    "bike modifications Pune",
    "riding gear",
    "crash guards",
    "motorcycle exhaust",
    "touring accessories",
  ],
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Onespot Automotive",
    title: "Onespot Automotive — Built for riders. Made for the road.",
    description: "Premium motorcycle accessories and precision modifications in Pune, Maharashtra.",
    images: [{ url: "/images/brand/onespot-logo.png", width: 862, height: 862, alt: "Onespot Automotive logo" }],
  },
  twitter: { card: "summary", images: ["/images/brand/onespot-logo.png"] },
  robots: { index: false, follow: false }, // demo build — do not index
};

export const viewport: Viewport = {
  themeColor: "#101010",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-scroll-behavior: opening another page jumps to its top; smooth scrolling is only for links within a page
    <html lang="en-IN" data-scroll-behavior="smooth" className={`${inter.variable} ${spaceGrotesk.variable} dark h-full`}>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
        <AppToaster />
      </body>
    </html>
  );
}
