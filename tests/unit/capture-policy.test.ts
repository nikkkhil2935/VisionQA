import { expect, it } from "vitest";
import {
  canonicalUrl,
  publicAddress,
  resolveTarget,
  selectDiscovery,
} from "../../packages/capture/src/policy.ts";
it.each([
  "http://localhost",
  "http://127.0.0.1",
  "http://10.2.3.4",
  "http://192.168.1.1",
  "http://169.254.169.254",
  "http://[::1]",
  "http://[::ffff:7f00:1]",
  "http://2130706433",
  "http://0x7f000001",
  "http://0177.0.0.1",
  "file:///etc/passwd",
  "data:text/html,x",
  "https://user:pass@example.com",
  "https://example.com:444",
  "http://internal",
  "http://foo.local",
  "http://foo.internal",
  "https://example.com:80",
  "http://example.com\\evil",
])("rejects unsafe URL %s", (url) => expect(() => canonicalUrl(url)).toThrow());
it("normalizes public URLs without changing query semantics", () => {
  expect(canonicalUrl("https://EXAMPLE.com:443/a?q=1#top").href).toBe(
    "https://example.com/a?q=1",
  );
  expect(canonicalUrl("https://bücher.de").hostname).toBe("xn--bcher-kva.de");
});
it.each([
  "0.0.0.0",
  "100.64.0.1",
  "172.16.0.1",
  "192.0.2.1",
  "198.18.0.1",
  "198.51.100.1",
  "203.0.113.1",
  "224.1.1.1",
  "240.1.1.1",
  "::",
  "::ffff:8.8.8.8",
  "fc00::1",
  "fe80::1",
  "ff02::1",
  "2001:db8::1",
  "2002:7f00:1::",
  "64:ff9b::7f00:1",
  "3fff::1",
])("blocks special address %s", (ip) => expect(publicAddress(ip)).toBe(false));
it("validates both families before returning a pinned numeric target", async () => {
  const url = canonicalUrl("https://example.com");
  await expect(
    resolveTarget(url, async () => ["8.8.8.8", "127.0.0.1"]),
  ).rejects.toThrow();
  await expect(resolveTarget(url, async () => [])).rejects.toThrow();
  await expect(
    resolveTarget(url, async () => {
      throw new Error("DNS failure");
    }),
  ).rejects.toThrow();
  await expect(
    resolveTarget(url, async () => ["8.8.8.8", "2606:4700::1111"]),
  ).resolves.toMatchObject({ address: "8.8.8.8", family: 4, port: 443 });
});
it("deduplicates bounded same-origin discovery without enabling public crawl", () => {
  expect(
    selectDiscovery("https://example.com/", [
      "/a",
      "/a#x",
      "https://evil.com",
      "/logout",
      "/b",
      "/c",
      "/d",
      "/e",
    ]),
  ).toEqual([
    "https://example.com/",
    "https://example.com/a",
    "https://example.com/b",
    "https://example.com/c",
    "https://example.com/d",
  ]);
});
