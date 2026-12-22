// Which database a script would touch, shown by host name only (never the URL, which holds the password).
// Shared by the seed, the account tool and the guards in package.json.
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export type DbTarget = { url: string; host: string; isLocal: boolean };

/** Host of a connection string. A `host=` parameter wins, as it does in the driver. Unreadable values count as remote. */
export function describeDb(url: string): DbTarget {
  try {
    const u = new URL(url);
    const host = u.searchParams.get("host") || u.hostname;
    return { url, host: host || "(socket)", isLocal: LOCAL_HOSTS.has(host) };
  } catch {
    return { url, host: "(unreadable address)", isLocal: false };
  }
}

/** The database the Prisma CLI uses (prisma.config.ts prefers the direct connection). */
export function cliDatabase(): DbTarget {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return describeDb(url);
}

/** Every database URL that is set, so a guard can check both the pooled and the direct one. */
export function allDatabases(): DbTarget[] {
  return [process.env.DATABASE_URL_UNPOOLED, process.env.DATABASE_URL].filter((u): u is string => !!u).map(describeDb);
}
