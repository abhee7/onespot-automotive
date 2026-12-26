/**
 * Whether roles that can read customer or money data, or change accounts, must use two-factor sign-in.
 *
 * The owner made it optional on 2026-12-26. Everyone can still switch it on for their own account, and whoever has it on
 * is always asked for the code. `true` makes it required again: people without it set it up at their next sign-in.
 */
export const REQUIRE_MFA: boolean = false;
