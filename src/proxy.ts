import { NextResponse, type NextRequest } from "next/server";
import { refreshAccountSession, usesAccount } from "@/lib/account/refresh";
import { SESSION_COOKIE, verifyToken } from "@/lib/auth/token";
import { MAINTENANCE_REFUSAL, maintenanceMode, pausedForMaintenance } from "@/lib/maintenance";
import { parseDsn } from "@/lib/monitoring/dsn";

const DEV = process.env.NODE_ENV === "development";
/** Admin screens reachable without a session. The second-factor screens (/admin/verify, /admin/mfa-setup) need the cookie. */
const PUBLIC_ADMIN = ["/admin/login", "/admin/forgot", "/admin/reset"];
/** Supplier photos waiting for permission are previewed from their source, in the admin only. */
const SUPPLIER_IMAGES = "https://cdn.shopify.com https://powertronicecu.com https://racedynamics.com";
/** Where the browser reports errors: this one Sentry organisation, and only when monitoring is set up. */
const MONITORING_ORIGIN = parseDsn(process.env.NEXT_PUBLIC_SENTRY_DSN)?.origin;

function contentSecurityPolicy(nonce: string, admin: boolean, local: boolean, support = false): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", // no nonce: toasts, dialogs, animations and charts set inline styles
    `img-src 'self' data: https://res.cloudinary.com https://images.unsplash.com${admin ? ` ${SUPPLIER_IMAGES}` : ""}`,
    "font-src 'self'",
    // the order support page sends an optional unboxing video straight to Cloudinary (signed for one file); no other page may
    `connect-src 'self'${support ? " https://api.cloudinary.com" : ""}${MONITORING_ORIGIN ? ` ${MONITORING_ORIGIN}` : ""}${DEV ? " ws:" : ""}`,
    "media-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    // the contact page embeds the workshop's Google map; nothing else may be framed, and never in the admin
    `frame-src ${admin ? "'none'" : "https://www.google.com"}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // `next start` on this computer has no https to upgrade to
    ...(local ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

/** The router decodes addresses, so the gate has to look at the decoded one too: /%61dmin is /admin. */
function decodedPath(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

/** Changes may only come from our own pages. Browsers set both headers themselves; a page cannot fake them. */
function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") === "same-origin";
  const host = request.headers.get("host");
  try {
    return !!host && new URL(origin).host === host.toLowerCase();
  } catch {
    return false; // "null" and other unreadable origins
  }
}

/**
 * Every page: a content security policy with a fresh nonce, and a request id for the logs.
 * Customer account pages and the checkout: an expired customer session is renewed. Nothing is decided here.
 * Admin: an optimistic gate that only checks the cookie's signature and expiry. The real checks (live session, second
 * factor, role, permission) are in the guards of every page, layout, server action and route handler.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const path = decodedPath(pathname);
  const isApi = path.startsWith("/api/admin");
  const isAdmin = path.startsWith("/admin");
  const isSupportApi = path.startsWith("/api/order-support");
  const isAccount = usesAccount(path);

  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const requestId = crypto.randomUUID();
  const hostname = (request.headers.get("host") ?? request.nextUrl.host).replace(/:\d+$/, "");
  const csp = contentSecurityPolicy(nonce, isAdmin, hostname === "localhost" || hostname === "127.0.0.1", path === "/order-support");

  const finish = (response: NextResponse) => {
    response.headers.set("Content-Security-Policy", csp);
    response.headers.set("x-request-id", requestId);
    if (isAdmin || isApi || isSupportApi || isAccount) response.headers.set("Cache-Control", "no-store");
    return response;
  };
  const next = () => {
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", csp); // Next reads the nonce from here
    headers.delete("Content-Security-Policy-Report-Only");
    headers.set("x-nonce", nonce);
    headers.set("x-request-id", requestId); // never the visitor's own value
    return finish(NextResponse.next({ request: { headers } }));
  };

  // before everything else, so nothing below can write either (a renewed session, a sign-in)
  if (pausedForMaintenance(maintenanceMode(), request.method, path)) {
    return finish(new NextResponse(MAINTENANCE_REFUSAL, { status: 503, headers: { "Content-Type": "text/plain", "Retry-After": "600", "Cache-Control": "no-store" } }));
  }
  // Next skips its own origin check when the Origin header is missing; browsers always send it on a POST
  if (request.method === "POST" && request.headers.has("next-action") && !sameOrigin(request)) {
    return finish(NextResponse.json({ error: "Forbidden" }, { status: 403 }));
  }
  // customers' evidence uploads: only from our own order support page
  if (isSupportApi && request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request)) {
    return finish(NextResponse.json({ error: "Forbidden" }, { status: 403 }));
  }
  if (isAccount) {
    const addCookies = await refreshAccountSession(request); // first: it may change the cookies the page is about to read
    const response = next();
    addCookies?.(response);
    return response;
  }
  if (!isAdmin && !isApi) return next();
  if (isApi && request.method !== "GET" && request.method !== "HEAD" && !sameOrigin(request)) {
    return finish(NextResponse.json({ error: "Forbidden" }, { status: 403 }));
  }
  if (PUBLIC_ADMIN.includes(path)) return next();
  if (await verifyToken(request.cookies.get(SESSION_COOKIE)?.value)) return next();
  if (isApi) return finish(NextResponse.json({ error: "Unauthorized" }, { status: 401 }));

  const url = request.nextUrl.clone();
  url.pathname = "/admin/login";
  url.search = "";
  if (path !== "/admin") url.searchParams.set("next", pathname + search);
  return finish(NextResponse.redirect(url));
}

export const config = {
  matcher: [
    // everything except files. Folders are named instead of "anything with a dot", which /admin/x.png would slip through.
    // Prefetches are not left out: that would let anyone skip the gate by sending a prefetch header.
    "/((?!_next/static|_next/image|images/|uploads/|favicon\\.ico$|icon\\.png$|apple-icon\\.png$|robots\\.txt$|sitemap\\.xml$).*)",
    "/admin/:path*",
    "/api/:path*",
    "/api/admin/:path*",
  ],
};
