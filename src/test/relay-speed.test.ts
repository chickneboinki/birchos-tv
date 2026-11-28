import { afterEach, describe, expect, it, vi } from "vitest";
import { createClaimsCache } from "@/lib/relay/claims-cache";
import { raceBackupProviders } from "@/lib/relay/fallback";
import { AstraRelayTransport } from "@/lib/relay/transport";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: "test-session" } } }) } },
}));

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("relay claim acceleration", () => {
  it("reuses verified claims for 60 seconds, then verifies again", async () => {
    let now = 1000;
    const cache = createClaimsCache(() => now);
    const verify = vi.fn(async () => ({ sub: "viewer", exp: 1000 }));
    await cache("issuer", "token", verify);
    now = 60_999;
    await cache("issuer", "token", verify);
    expect(verify).toHaveBeenCalledTimes(1);
    now = 61_000;
    await cache("issuer", "token", verify);
    expect(verify).toHaveBeenCalledTimes(2);
  });
  it("never accepts cached claims past their token expiry", async () => {
    let now = 1000;
    const cache = createClaimsCache(() => now);
    const verify = vi.fn(async () => ({ sub: "viewer", exp: 2 }));
    expect(await cache("issuer", "token", verify)).toEqual({ sub: "viewer", exp: 2 });
    now = 2000;
    expect(await cache("issuer", "token", verify)).toBeNull();
    expect(verify).toHaveBeenCalledTimes(2);
  });
  it("isolates tokens and issuers and never caches failed verification", async () => {
    const cache = createClaimsCache(() => 0);
    const valid = vi.fn(async () => ({ sub: "viewer", exp: 1000 }));
    const invalid = vi.fn(async () => null);
    await cache("a", "valid", valid);
    expect(await cache("a", "invalid", invalid)).toBeNull();
    expect(await cache("a", "invalid", invalid)).toBeNull();
    expect(await cache("b", "valid", invalid)).toBeNull();
    expect(invalid).toHaveBeenCalledTimes(3);
  });
  it("bounds the cache to 256 completed verifications", async () => {
    const cache = createClaimsCache(() => 0);
    const verify = vi.fn(async () => ({ sub: "viewer", exp: 1000 }));
    for (let i = 0; i < 257; i++) await cache("issuer", String(i), verify);
    await cache("issuer", "0", verify);
    expect(verify).toHaveBeenCalledTimes(258);
  });
});

describe("bounded provider fallback", () => {
  const providers = [{ id: "super_barbarian" }, { id: "a" }, { id: "b" }, { id: "c" }, { id: "royal_champion" }];
  it("races two backups and cancels the loser without trying Royal Champion", async () => {
    const started: string[] = [];
    const signals: AbortSignal[] = [];
    const result = await raceBackupProviders(providers, async (id, signal) => {
      started.push(id); signals.push(signal);
      if (id === "b") return "working";
      return new Promise<string | null>(resolve => signal.addEventListener("abort", () => resolve(null)));
    });
    expect(result).toBe("working");
    expect(started).toEqual(["a", "b"]);
    expect(signals.every(s => s.aborted)).toBe(true);
  });
  it("tries Royal Champion only after all ordinary backups fail", async () => {
    const started: string[] = [];
    const result = await raceBackupProviders(providers, async id => {
      started.push(id); return id === "royal_champion" ? "last" : null;
    });
    expect(result).toBe("last");
    expect(started).toEqual(["a", "b", "c", "royal_champion"]);
  });
  it("bounds hung backup attempts to eight seconds", async () => {
    vi.useFakeTimers();
    const started: string[] = [];
    const pending = raceBackupProviders(providers, async id => {
      started.push(id);
      return id === "c" ? "next" : new Promise<string | null>(() => {});
    });
    await vi.advanceTimersByTimeAsync(8000);
    expect(await pending).toBe("next");
    expect(started).toEqual(["a", "b", "c"]);
  });
  it("stops on navigation cancellation", async () => {
    const abort = new AbortController();
    const started: string[] = [];
    const pending = raceBackupProviders(providers, async id => {
      started.push(id); return new Promise<string | null>(() => {});
    }, abort.signal);
    abort.abort();
    expect(await pending).toBeNull();
    expect(started).toEqual(["a", "b"]);
  });
});

it("delivers the first segment bytes before the segment finishes downloading", async () => {
  let finish: (() => void) | undefined;
  const metadata = new TextEncoder().encode(JSON.stringify({ status: 200, statusText: "OK", headers: [["content-type", "video/mp2t"], ["content-length", "4"]] }));
  const prefix = new Uint8Array(4 + metadata.length);
  new DataView(prefix.buffer).setUint32(0, metadata.length); prefix.set(metadata, 4);
  const body = new ReadableStream<Uint8Array>({ start(controller) {
    controller.enqueue(prefix); controller.enqueue(new Uint8Array([1, 2]));
    finish = () => { controller.enqueue(new Uint8Array([3, 4])); controller.close(); };
  } });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { headers: { "x-astra-status": "framed" } })));
  const transport = new AstraRelayTransport();
  const response = await transport.request(new URL("https://cdn.example.com/segment.ts"), "GET", null, [], undefined);
  const reader = response.body.getReader();
  expect(Array.from((await reader.read()).value ?? [])).toEqual([1, 2]);
  if (!finish) throw new Error("Missing segment completion");
  finish();
  expect(Array.from((await reader.read()).value ?? [])).toEqual([3, 4]);
  expect((await reader.read()).done).toBe(true);
});