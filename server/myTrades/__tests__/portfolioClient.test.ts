import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { ALLOWED_PATHS, KalshiPortfolioClient, parsePrivateKey, signRequest } from "../../services/kalshiPortfolioClient";

const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

function mockFetch(responses: Array<{ status: number; body?: unknown }>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses.shift() ?? { status: 200, body: {} };
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

const client = (impl: typeof fetch) =>
  new KalshiPortfolioClient({ credentials: { keyId: "key-1", privateKey: parsePrivateKey(pem) }, fetchImpl: impl, baseDelayMs: 1, minIntervalMs: 0 });

describe("signing", () => {
  it("signs timestamp+GET+path with RSA-PSS SHA-256 (salt = digest length)", () => {
    const sig = signRequest(parsePrivateKey(pem), "1703123456789", "/trade-api/v2/portfolio/balance");
    const ok = crypto.verify(
      "sha256",
      Buffer.from("1703123456789GET/trade-api/v2/portfolio/balance"),
      { key: publicKey, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 },
      Buffer.from(sig, "base64"),
    );
    expect(ok).toBe(true);
  });

  it("accepts a PEM pasted with literal \\n", () => {
    expect(() => parsePrivateKey(pem.replace(/\n/g, "\\n"))).not.toThrow();
  });

  it("never echoes the key in errors", () => {
    expect(() => parsePrivateKey("-----BEGIN PRIVATE KEY-----secretstuff")).toThrow(/not a valid PEM/);
    try { parsePrivateKey("secretstuff"); } catch (e) { expect((e as Error).message).not.toContain("secretstuff"); }
  });
});

describe("read-only guard", () => {
  it("only allows GET /portfolio paths", () => {
    expect(ALLOWED_PATHS.every((p) => p.startsWith("/portfolio/"))).toBe(true);
    expect(ALLOWED_PATHS).not.toContain("/portfolio/orders");
  });

  it("has no write methods", () => {
    const proto = Object.getOwnPropertyNames(KalshiPortfolioClient.prototype);
    for (const bad of ["post", "put", "delete", "patch", "createOrder", "cancelOrder", "amendOrder", "transfer"]) {
      expect(proto).not.toContain(bad);
    }
  });

  it("sends GET with auth headers, signs the path without the query string", async () => {
    const { impl, calls } = mockFetch([{ status: 200, body: { fills: [], cursor: "" } }]);
    await client(impl).getFills({ minTs: 100 });
    expect(calls).toHaveLength(1);
    expect(calls[0].init.method).toBe("GET");
    expect(calls[0].url).toBe("https://api.elections.kalshi.com/trade-api/v2/portfolio/fills?limit=1000&min_ts=100");
    const h = calls[0].init.headers as Record<string, string>;
    expect(h["KALSHI-ACCESS-KEY"]).toBe("key-1");
    const ok = crypto.verify(
      "sha256",
      Buffer.from(`${h["KALSHI-ACCESS-TIMESTAMP"]}GET/trade-api/v2/portfolio/fills`),
      { key: publicKey, padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 },
      Buffer.from(h["KALSHI-ACCESS-SIGNATURE"], "base64"),
    );
    expect(ok).toBe(true);
  });
});

describe("pagination and retries", () => {
  it("follows the cursor to the end", async () => {
    const { impl, calls } = mockFetch([
      { status: 200, body: { fills: [{ fill_id: "a" }], cursor: "c1" } },
      { status: 200, body: { fills: [{ fill_id: "b" }], cursor: "c2" } },
      { status: 200, body: { fills: [{ fill_id: "c" }], cursor: "" } },
    ]);
    const fills = await client(impl).getFills();
    expect(fills.map((f) => f.fill_id)).toEqual(["a", "b", "c"]);
    expect(calls[1].url).toContain("cursor=c1");
    expect(calls[2].url).toContain("cursor=c2");
  });

  it("backs off and retries on 429", async () => {
    const { impl, calls } = mockFetch([
      { status: 429 },
      { status: 429 },
      { status: 200, body: { balance: 1234 } },
    ]);
    const b = await client(impl).getBalance();
    expect(b.balance).toBe(1234);
    expect(calls).toHaveLength(3);
  });

  it("errors carry the status and code, not the body", async () => {
    const { impl } = mockFetch([{ status: 401, body: { error: { code: "authentication_error", message: "acct 12345 details" } } }]);
    await expect(client(impl).getBalance()).rejects.toThrow(/HTTP 401 \(authentication_error\)/);
    const { impl: impl2 } = mockFetch([{ status: 401, body: { error: { code: "x", message: "acct 12345 details" } } }]);
    await client(impl2).getBalance().catch((e) => expect((e as Error).message).not.toContain("12345"));
  });
});
