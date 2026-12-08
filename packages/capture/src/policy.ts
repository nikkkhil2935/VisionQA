import { BlockList, isIP } from "node:net";
import { Resolver } from "node:dns/promises";
export const policyVersion = "2026-12-08-conservative-v1";
const ipv4 = new BlockList(),
  ipv6 = new BlockList(),
  global6 = new BlockList();
for (const [ip, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
  ["192.31.196.0", 24],
  ["192.52.193.0", 24],
  ["192.175.48.0", 24],
] as const)
  ipv4.addSubnet(ip, prefix, "ipv4");
global6.addSubnet("2000::", 3, "ipv6");
for (const [ip, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
  ["2620:4f:8000::", 48],
] as const)
  ipv6.addSubnet(ip, prefix, "ipv6");
export function publicAddress(address: string) {
  if (address.includes("%")) return false;
  const family = isIP(address);
  return family === 4
    ? !ipv4.check(address, "ipv4")
    : family === 6 &&
        global6.check(address, "ipv6") &&
        !ipv6.check(address, "ipv6");
}
export function hostnameOf(url: URL) {
  return url.hostname.replace(/^\[|\]$/g, "");
}
export function canonicalUrl(input: string) {
  if (
    input.length > 4096 ||
    /[\s\\]/u.test(input) ||
    Array.from(input).some(
      (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
    ) ||
    !/^https?:\/\//i.test(input)
  )
    throw new Error("Invalid HTTP(S) URL");
  const url = new URL(input);
  if (
    url.username ||
    url.password ||
    !["http:", "https:"].includes(url.protocol) ||
    url.port
  )
    throw new Error("Disallowed credentials, scheme or port");
  const host = hostnameOf(url);
  if (isIP(host)) {
    if (!publicAddress(host)) throw new Error("Blocked IP address");
  } else {
    const name = host.replace(/\.$/, "");
    if (
      name.length > 253 ||
      !name.includes(".") ||
      !name
        .split(".")
        .every((p) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(p)) ||
      /(?:^|\.)(?:localhost|local|internal|home|lan|test|invalid|onion|arpa)$/i.test(
        name,
      )
    )
      throw new Error("Blocked or invalid hostname");
    url.hostname = name;
  }
  url.hash = "";
  return url;
}
export type ResolverFn = (hostname: string) => Promise<string[]>;
export async function dnsAddresses(host: string) {
  const resolver = new Resolver({ timeout: 3000, tries: 1 });
  const lookup = async (family: 4 | 6) => {
    try {
      return family === 4
        ? await resolver.resolve4(host + ".")
        : await resolver.resolve6(host + ".");
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENODATA") return [];
      throw e;
    }
  };
  try {
    return (await Promise.all([lookup(4), lookup(6)])).flat();
  } finally {
    resolver.cancel();
  }
}
export async function resolveTarget(
  input: URL,
  resolver: ResolverFn = dnsAddresses,
) {
  const url = canonicalUrl(input.href),
    hostname = hostnameOf(url);
  const addresses = isIP(hostname) ? [hostname] : await resolver(hostname);
  if (
    !addresses.length ||
    addresses.length > 64 ||
    addresses.some((a) => !publicAddress(a))
  )
    throw new Error("Blocked DNS answer");
  const address = addresses[0]!,
    family = isIP(address);
  if (family !== 4 && family !== 6) throw new Error("Invalid numeric address");
  return {
    address,
    family,
    hostname,
    port: url.protocol === "https:" ? 443 : 80,
    url,
  };
}
export function selectDiscovery(seed: string, links: readonly string[]) {
  const root = canonicalUrl(seed),
    selected = new Set([root.href]);
  for (const href of links.slice(0, 500)) {
    if (selected.size >= 5) break;
    try {
      const url = canonicalUrl(new URL(href, root).href);
      if (
        url.origin !== root.origin ||
        /(?:^|\/)(?:logout|signout|delete|remove|unsubscribe)(?:\/|$)/i.test(
          url.pathname,
        ) ||
        /\.(?:png|jpe?g|gif|pdf|zip|css|js|svg|mp4)$/i.test(url.pathname)
      )
        continue;
      selected.add(url.href);
    } catch {
      /* Ignore unsupported discovery links. */
    }
  }
  return [...selected];
}
