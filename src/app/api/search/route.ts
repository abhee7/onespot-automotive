import { NextResponse, type NextRequest } from "next/server";
import { reportError } from "@/lib/audit";
import { clientIp, overLimit } from "@/lib/rate-limit";
import { searchProducts } from "@/services/catalog";

export const dynamic = "force-dynamic";

// GET /api/search?q=helmet → lightweight product suggestions for the header search dialog
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  if (q.trim().length < 2) return NextResponse.json({ items: [] });
  let items: Awaited<ReturnType<typeof searchProducts>>;
  try {
    if (await overLimit("search", await clientIp(), 120, 60_000)) return NextResponse.json({ items: [], error: "Too many searches" }, { status: 429, headers: { "Retry-After": "60" } });
    items = await searchProducts(q, 6);
  } catch (e) {
    // the header search shows "no suggestions" instead of breaking; the full search page still works on Enter
    await reportError("search", e);
    return NextResponse.json({ items: [], error: "Search is unavailable right now" }, { status: 503 });
  }
  return NextResponse.json({
    items: items.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      price: p.price,
      priceFrom: p.priceFrom,
      variantCount: p.variantCount,
      image: p.image?.url ?? null,
      category: p.category.name,
    })),
  });
}
