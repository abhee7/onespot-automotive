// Guards for server-side image downloads, so an address in the catalogue cannot make the server call something internal.
// No server-only import so it can be unit-tested.
import { lookup, type LookupAddress } from "node:dns";
import { BlockList, isIPv4, isIPv6, type LookupFunction } from "node:net";

/** The only sites images are ever copied from. A new supplier is added here on purpose. */
const ALLOWED_HOSTS = new Set(["cdn.shopify.com", "powertronicecu.com", "www.powertronicecu.com", "racedynamics.com", "www.racedynamics.com"]);

/**
 * https on the standard port of an allowed site. Because the name must match exactly, every IP address, localhost,
 * internal name, trailing dot and look-alike is refused too. Call it again for every redirect.
 */
export function assertSafeRemoteUrl(u: URL): void {
  if (u.protocol !== "https:") throw new Error("Only https image URLs are allowed.");
  if (u.username || u.password) throw new Error("Image URLs must not contain credentials.");
  if (u.port) throw new Error("Image URLs must use the standard https port.");
  if (!ALLOWED_HOSTS.has(u.hostname)) throw new Error("Image URL is not on an allowed supplier site.");
}

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, bits, "ipv4");
// Teredo and 6to4 carry an IPv4 address inside; documentation range
for (const [net, bits] of [["2001::", 32], ["2002::", 16], ["2001:db8::", 32]] as const) blocked.addSubnet(net, bits, "ipv6");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6"); // loopback, private, link-local, multicast and mapped IPv4 are all outside it

export function isPublicAddress(address: string): boolean {
  if (isIPv4(address)) return !blocked.check(address, "ipv4");
  return isIPv6(address) && publicV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

/**
 * DNS lookup for the download itself: the connection uses exactly the addresses checked here, so a name cannot answer
 * with a public address for the check and an internal one a moment later. One internal address refuses the whole name.
 */
export const safeLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (err, found) => {
    const addresses = found as LookupAddress[] | undefined;
    if (err || !addresses?.length) return callback(err ?? new Error("Image site not found."), "", 0);
    if (!addresses.every((a) => isPublicAddress(a.address))) return callback(new Error("Image site points to a private or local address."), "", 0);
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};
