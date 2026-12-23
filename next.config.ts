import type { NextConfig } from "next";

// Only our own Cloudinary account when its name is known at build time; without it any account is allowed, as before.
const cloud = (process.env.CLOUDINARY_CLOUD_NAME ?? "").trim().replace(/^["']|["']$/g, "");
const ownCloud = /^[A-Za-z0-9_-]+$/.test(cloud) ? { pathname: `/${cloud}/**` } : {};

// The content security policy of pages is set per request in src/proxy.ts.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self), usb=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  // Cache Components is intentionally OFF: the storefront and admin read live
  // data from PostgreSQL on each request (pages export `dynamic = "force-dynamic"`).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The development server prints what each form sends, passwords included
  logging: { serverFunctions: false },
  images: {
    localPatterns: [
      { pathname: "/images/**", search: "" },
      { pathname: "/uploads/**", search: "" },
    ],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "res.cloudinary.com", ...ownCloud },
    ],
  },
  async redirects() {
    // the policy moved to /policies/...; old links (and the footer of cached pages) still arrive
    return [{ source: "/returns", destination: "/policies/no-returns-or-exchanges", permanent: true }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // later entries win: the address of this page leads to a one-time link
      { source: "/admin/reset", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      // an uploaded file opened directly can never run anything
      { source: "/uploads/:path*", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; sandbox" }] },
    ];
  },
  // database backups (customer data), secrets and tooling must never be packed into a server function
  outputFileTracingExcludes: {
    "/*": ["./backups/**/*", "./storage/**/*", "./.env*", "./.git/**/*", "./.agents/**/*", "./.claude/**/*", "./.windsurf/**/*"],
  },
  poweredByHeader: false,
};

export default nextConfig;
