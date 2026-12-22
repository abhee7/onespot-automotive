// Text for a failed row in an import or sync report. Our own checks throw plain Errors with a message meant for the
// admin; database and driver errors can carry query and schema details, so only their code is shown.
export function errorText(e: unknown): string {
  if (e instanceof Error) {
    const code = (e as { code?: unknown }).code;
    if (e.name.startsWith("PrismaClient") || typeof code === "string") return `Database error${typeof code === "string" ? ` ${code}` : ""}. Details are in the server log.`;
    return e.message.slice(0, 500);
  }
  return "Unexpected error.";
}
