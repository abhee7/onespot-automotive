import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/admin/auth-card";
import { ResetForm } from "@/components/admin/reset-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Set a new password", referrer: "no-referrer" };

export default function ResetPage() {
  return (
    <AuthCard
      subtitle="Set a new password"
      footer={
        <Link href="/admin/login" className="hover:text-foreground">
          ← Back to sign in
        </Link>
      }
    >
      <ResetForm />
    </AuthCard>
  );
}
