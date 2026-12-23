import Link from "next/link";
import { connection } from "next/server";
import { Logo } from "@/components/brand/logo";
import { StatusScreen } from "@/components/layout/status-screen";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  // rendered per request: a page built in advance has no nonce, and the browser would refuse its scripts
  await connection();
  return (
    <main className="flex min-h-svh flex-1 flex-col">
      <StatusScreen
        eyebrow="Error 404"
        title="Wrong turn"
        text="This page does not exist, or it has moved. Let's get you back on the road."
        top={<Logo />}
      >
        <Button asChild variant="brand" size="xl">
          <Link href="/">Back to home</Link>
        </Button>
        <Button asChild variant="outline-light" size="xl">
          <Link href="/shop">Browse the shop</Link>
        </Button>
      </StatusScreen>
    </main>
  );
}
