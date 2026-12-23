import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/admin/auth-card";
import { ForgotForm } from "@/components/admin/forgot-form";
import { supabaseConfig } from "@/lib/account/config";
import { emailConfigured } from "@/lib/email";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPage() {
  return (
    <AuthCard
      subtitle="Forgot password"
      footer={
        <Link href="/admin/login" className="hover:text-foreground">
          ← Back to sign in
        </Link>
      }
    >
      {emailConfigured() || supabaseConfig() ? (
        <ForgotForm />
      ) : (
        <p className="text-sm text-text-muted">
          Password emails are not set up for this store. Ask a Super Admin to create a password link for you: Settings › Security › Administrators › Create password link.
        </p>
      )}
    </AuthCard>
  );
}
