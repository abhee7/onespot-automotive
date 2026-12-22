// Password rules shared by the forms and the server. Length and "not a known or guessable password" matter more than
// forcing symbols, which people satisfy with Password1!.
export const PASSWORD_MIN = 12;
export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters. Three or four unrelated words work well.`;

// Fragments of the most used passwords, plus anything guessable from this shop and the old sample accounts.
const COMMON = ["password", "passw0rd", "p@ssword", "p@ssw0rd", "qwerty", "asdfgh", "zxcvbn", "letmein", "iloveyou", "welcome", "admin", "123456", "654321", "abc123", "111111", "000000", "changeme", "onespot", "motorcycle", "india123"];
// Fingerprints (FNV-1a) of the retired sample passwords once published in this repository, lower-cased: kept out of the source
const PUBLISHED = ["d3a6c36e", "6e4a137f"];
function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (const c of new TextEncoder().encode(text)) h = Math.imul(h ^ c, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** Why a new password is not accepted, or null when it is fine. */
export function passwordProblem(password: string, personal: string[] = []): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters`;
  if (new TextEncoder().encode(password).length > 72) return "Use at most 72 characters"; // bcrypt ignores the rest
  const lower = password.toLowerCase();
  if (PUBLISHED.includes(fingerprint(lower))) return "This password is published in the project. Choose another";
  if (new Set(lower).size < 6) return "Use more different characters";
  // a common word is fine inside a long phrase, not as most of the password
  const rest = COMMON.reduce((s, w) => s.replaceAll(w, ""), lower);
  if (rest.length < 8) return "This is too close to a common password";
  for (const part of personal.flatMap((p) => p.toLowerCase().split(/[^a-z0-9]+/))) {
    if (part.length >= 4 && lower.includes(part)) return "Do not use your name or email in the password";
  }
  return null;
}
