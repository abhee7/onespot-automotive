import type { NextConfig } from "next";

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
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
  // database backups (customer data), secrets and tooling must never be packed into a server function
  outputFileTracingExcludes: {
    "/*": ["./backups/**/*", "./.env*", "./.git/**/*", "./.agents/**/*", "./.claude/**/*", "./.windsurf/**/*"],
  },
  poweredByHeader: false,
};

export default nextConfig;
