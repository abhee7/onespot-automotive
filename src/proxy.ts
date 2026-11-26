import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifyToken } from "@/lib/auth/token";

/**
 * Optimistic gate for the admin area: verifies the JWT signature/expiry only.
 * Real authorization (DB-fresh role + isActive) happens in the server-side guards of every
 * page, layout, server action and route handler.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/admin");

  if (pathname === "/admin/login") return NextResponse.next();

  const session = await verifyToken(request.cookies.get(SESSION_COOKIE)?.value);
  const allowed = session && (session.role === "ADMIN" || session.role === "STAFF");

  if (!allowed) {
    if (isApi) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    if (pathname !== "/admin") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
