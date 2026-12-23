import Link from "next/link";
import { StatusScreen } from "@/components/layout/status-screen";
import { Button } from "@/components/ui/button";

// A product, category or brand that does not exist (notFound() in a store page): shown inside the shop's header and
// footer, so the visitor can carry on browsing. Unmatched URLs still get the root not-found page.
export default function StoreNotFound() {
  return (
    <StatusScreen
      eyebrow="Error 404"
      title="Wrong turn"
      text="We could not find that page. The product may have been removed or renamed. Try the shop, or ask us and we will check whether we can get it for you."
      className="min-h-[75svh]"
    >
      <Button asChild variant="brand" size="xl">
        <Link href="/shop">Browse the shop</Link>
      </Button>
      <Button asChild variant="outline-light" size="xl">
        <Link href="/shop-by-bike">Shop by bike</Link>
      </Button>
      <Button asChild variant="outline-light" size="xl">
        <Link href="/contact">Contact us</Link>
      </Button>
    </StatusScreen>
  );
}
