import "server-only";

// Transactional email through Resend's HTTP API. Without RESEND_API_KEY and EMAIL_FROM nothing is sent and callers say so.
export const emailConfigured = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

/** Resend's shared test sender only delivers to the Resend account owner, so customers need the shop's own verified domain. */
export const canEmailCustomers = () => emailConfigured() && !/@resend\.dev>?\s*$/i.test(process.env.EMAIL_FROM ?? "");

export async function sendEmail(to: string, subject: string, text: string, replyTo?: string | null): Promise<boolean> {
  if (!emailConfigured()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[email] not sent: HTTP", res.status);
    return res.ok;
  } catch {
    console.error("[email] not sent: provider unreachable");
    return false;
  }
}

export async function sendSecurityAlert(action: string, summary: string, requestId: string): Promise<void> {
  const to = process.env.SECURITY_ALERT_EMAIL;
  if (!to) return;
  await sendEmail(to, `Onespot admin security alert: ${action}`, `${summary}\n\nReference: ${requestId}\nDetails: Admin > Settings > Security > Audit log.`);
}
