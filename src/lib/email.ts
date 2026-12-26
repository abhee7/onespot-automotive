import "server-only";
import { captureServerFailure } from "@/lib/monitoring/server";

// Transactional email through Resend's HTTP API. Without RESEND_API_KEY and EMAIL_FROM nothing is sent and callers say so.
export const emailConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  if (!emailConfigured()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[email] not sent: HTTP", res.status);
      captureServerFailure("email", new Error(`Email not sent: HTTP ${res.status}`));
    }
    return res.ok;
  } catch (e) {
    console.error("[email] not sent: provider unreachable");
    captureServerFailure("email", e);
    return false;
  }
}

export async function sendSecurityAlert(action: string, summary: string, requestId: string): Promise<void> {
  const to = process.env.SECURITY_ALERT_EMAIL;
  if (!to) return;
  await sendEmail(to, `Onespot admin security alert: ${action}`, `${summary}\n\nReference: ${requestId}\nDetails: Admin > Settings > Security > Audit log.`);
}
