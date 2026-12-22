import "server-only";
import bcrypt from "bcryptjs";

export const BCRYPT_COST = 12;
export const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_COST);

// A real cost-12 hash of a random value nobody knows: an unknown email takes as long to refuse as a wrong password.
const DUMMY_HASH = "$2b$12$tBCQRBKAN4OdGwXmMzaYXO0mu4gCLS0ZDNmrJFUqhLgPJ0QEWieMS";

export async function checkPassword(password: string, hash: string | null | undefined): Promise<boolean> {
  const ok = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return !!hash && ok;
}
