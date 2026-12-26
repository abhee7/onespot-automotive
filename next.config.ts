import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { parseDsn } from "./src/lib/monitoring/dsn";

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
  // tells the browser too where it runs; a build on a computer never counts as production
  env: { NEXT_PUBLIC_MONITORING_ENV: process.env.VERCEL_ENV ?? "development" },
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

// Error monitoring (docs/SENTRY-SETUP.md). Without a DSN the configuration is exactly the one above.
// SENTRY_AUTH_TOKEN is read here, while building, and by nothing else.
const { SENTRY_ORG: org, SENTRY_PROJECT: project, SENTRY_AUTH_TOKEN: authToken } = process.env;
const uploadSourceMaps = !!(org && project && authToken);

export default parseDsn(process.env.NEXT_PUBLIC_SENTRY_DSN)
  ? withSentryConfig(nextConfig, {
      org,
      project,
      authToken,
      // source maps are made only when they can be uploaded, and deleted before anything is served
      sourcemaps: uploadSourceMaps ? { upload: true, delete: true } : { upload: false },
      // a problem at Sentry must never stop a release of the shop
      errorHandler: (error) => console.warn("[sentry] source maps were not uploaded:", error.message),
      silent: !process.env.CI,
      telemetry: false,
      bundleSizeOptimizations: { excludeDebugStatements: true },
    })
  : nextConfig;
