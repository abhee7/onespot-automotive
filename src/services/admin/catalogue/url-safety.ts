// Pure URL guard for server-side image downloads (SSRF hardening). No server-only import so it can be unit-tested.
/** Rejects non-https URLs, credentials and obvious loopback / private / link-local hosts (SSRF hardening). */
export function assertSafeRemoteUrl(u: URL): void {
  if (u.protocol !== "https:") throw new Error("Only https image URLs are allowed.");
  if (u.username || u.password) throw new Error("Image URLs must not contain credentials.");
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const privateV4 = /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local") || privateV4.test(h) || h === "::1" || (h.includes(":") && /^(fc|fd|fe80)/.test(h))) {
    throw new Error("Image URL points to a private or local address.");
  }
}
