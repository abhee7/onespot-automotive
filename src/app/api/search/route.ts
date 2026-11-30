import { NextResponse, type NextRequest } from "next/server";
import { searchProducts } from "@/services/catalog";

export const dynamic = "force-dynamic";

// GET /api/search?q=helmet → lightweight product suggestions for the header search dialog
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 80);
  if (q.trim().length < 2) return NextResponse.json({ items: [] });
  const items = await searchProducts(q, 6);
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
