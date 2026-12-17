/**
 * @file server/services/kalshiPortfolioClient.ts
 * @description Read-only, authenticated client for Kalshi's /portfolio GET
 * endpoints (fills, positions, settlements, balance) used by My Trades.
 *
 * Safety rules, enforced in code:
 * - The only HTTP method this file can send is GET. There is no POST, PUT,
 *   PATCH or DELETE path, and no order, cancel, amend or transfer method.
 * - Every request path must be one of ALLOWED_PATHS (all under /portfolio).
 * - Credentials are read from the environment (Replit Secrets:
 *   KALSHI_API_KEY_ID, KALSHI_PRIVATE_KEY) and are never logged.
 * - Errors carry only the HTTP status and Kalshi's error code, never a
 *   response body.
 *
 * Signing (docs.kalshi.com, "Quick start: authenticated requests"):
 * message = timestamp_ms + "GET" + full path from the API root without the
 * query string (e.g. /trade-api/v2/portfolio/fills), signed with RSA-PSS,
 * SHA-256, MGF1(SHA-256), salt length = digest length (32), base64.
 */

import crypto from "crypto";

export const KALSHI_TRADE_API = "https://api.elections.kalshi.com/trade-api/v2";
const API_PATH_PREFIX = new URL(KALSHI_TRADE_API).pathname; // "/trade-api/v2"

export const ALLOWED_PATHS = [
  "/portfolio/fills",
  "/portfolio/positions",
  "/portfolio/settlements",
  "/portfolio/balance",
] as const;
export type PortfolioPath = (typeof ALLOWED_PATHS)[number];

// ---------- Response types (current API: dollar strings, *_fp counts) ----------

export interface KalshiFillV2 {
  fill_id: string;
  trade_id?: string;
  order_id: string;
  ticker: string;
  market_ticker?: string;
  outcome_side?: "yes" | "no";
  book_side?: "bid" | "ask";
  /** Deprecated by Kalshi; may be missing. */
  side?: "yes" | "no";
  /** Deprecated by Kalshi; may be missing. */
  action?: "buy" | "sell";
  count_fp?: string;
  count?: number;
  yes_price_dollars?: string;
  no_price_dollars?: string;
  fee_cost?: string;
  is_taker?: boolean;
  created_time?: string;
  ts?: number;
  exchange_index?: number;
}

export interface KalshiSettlementV2 {
  ticker: string;
  event_ticker: string;
  market_result: "yes" | "no" | "scalar" | string;
  yes_count_fp?: string;
  yes_total_cost_dollars?: string;
  no_count_fp?: string;
  no_total_cost_dollars?: string;
  /** Cents. */
  revenue: number;
  settled_time: string;
  fee_cost?: string;
  /** Payout of one YES contract, in cents. */
  value?: number | null;
}

export interface KalshiMarketPositionV2 {
  ticker: string;
  position_fp?: string;
  market_exposure_dollars?: string;
  realized_pnl_dollars?: string;
  fees_paid_dollars?: string;
  total_traded_dollars?: string;
  last_updated_ts?: string;
}

export interface KalshiBalanceV2 {
  balance: number;
  balance_dollars?: string;
  portfolio_value?: number;
  updated_ts?: number;
}

// ---------- Errors ----------

export class KalshiPortfolioError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
    this.name = "KalshiPortfolioError";
  }
}

// ---------- Credentials & signing ----------

export interface KalshiCredentials {
  keyId: string;
  privateKey: crypto.KeyObject;
}

/** Accepts a PEM pasted with real newlines or with literal "\n" sequences. */
export function parsePrivateKey(pem: string): crypto.KeyObject {
  const normalized = pem.includes("\\n") ? pem.replace(/\\n/g, "\n") : pem;
  try {
    return crypto.createPrivateKey(normalized.trim());
  } catch {
    // Never include the key text in the error.
    throw new Error("KALSHI_PRIVATE_KEY is not a valid PEM private key");
  }
}

export function hasKalshiCredentials(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.KALSHI_API_KEY_ID && env.KALSHI_PRIVATE_KEY);
}

export function loadCredentials(env: NodeJS.ProcessEnv = process.env): KalshiCredentials {
  const keyId = env.KALSHI_API_KEY_ID;
  const pem = env.KALSHI_PRIVATE_KEY;
  if (!keyId || !pem) {
    throw new Error("KALSHI_API_KEY_ID and KALSHI_PRIVATE_KEY must be set in Replit Secrets");
  }
  return { keyId: keyId.trim(), privateKey: parsePrivateKey(pem) };
}

/** Signs timestamp + "GET" + path (path without query string). */
export function signRequest(privateKey: crypto.KeyObject, timestampMs: string, signedPath: string): string {
  const message = `${timestampMs}GET${signedPath}`;
  const keyType = privateKey.asymmetricKeyType;
  if (keyType === "ed25519") {
    return crypto.sign(null, Buffer.from(message), privateKey).toString("base64");
  }
  return crypto
    .sign("sha256", Buffer.from(message), {
      key: privateKey,
      padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
      saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST,
    })
    .toString("base64");
}

// ---------- Client ----------

type Query = Record<string, string | number | undefined>;

export interface PortfolioClientOptions {
  credentials?: KalshiCredentials;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  baseDelayMs?: number;
  /** Minimum gap between requests (Kalshi 429s on bursts). */
  minIntervalMs?: number;
}

export class KalshiPortfolioClient {
  private creds: KalshiCredentials;
  private fetchImpl: typeof fetch;
  private maxRetries: number;
  private baseDelayMs: number;
  private minIntervalMs: number;
  private nextSlotAt = 0;

  constructor(opts: PortfolioClientOptions = {}) {
    this.creds = opts.credentials ?? loadCredentials();
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.maxRetries = opts.maxRetries ?? 6;
    this.baseDelayMs = opts.baseDelayMs ?? 1000;
    this.minIntervalMs = opts.minIntervalMs ?? 250;
  }

  private sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  private async throttle() {
    const slot = Math.max(Date.now(), this.nextSlotAt);
    this.nextSlotAt = slot + this.minIntervalMs;
    if (slot > Date.now()) await this.sleep(slot - Date.now());
  }

  /** The single network method. GET only, allow-listed /portfolio paths only. */
  private async get<T>(path: PortfolioPath, query: Query = {}): Promise<T> {
    if (!(ALLOWED_PATHS as readonly string[]).includes(path)) {
      throw new Error(`Blocked: ${path} is not an allowed read-only portfolio path`);
    }
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== "") qs.set(k, String(v));
    const url = `${KALSHI_TRADE_API}${path}${qs.size ? `?${qs}` : ""}`;
    const signedPath = `${API_PATH_PREFIX}${path}`;

    for (let attempt = 0; ; attempt++) {
      await this.throttle();
      const ts = String(Date.now());
      let res: Response;
      try {
        res = await this.fetchImpl(url, {
          method: "GET",
          headers: {
            Accept: "application/json",
            "KALSHI-ACCESS-KEY": this.creds.keyId,
            "KALSHI-ACCESS-TIMESTAMP": ts,
            "KALSHI-ACCESS-SIGNATURE": signRequest(this.creds.privateKey, ts, signedPath),
          },
          signal: AbortSignal.timeout(30000),
        });
      } catch (err) {
        if (attempt >= this.maxRetries) throw new KalshiPortfolioError(`GET ${path} failed: ${(err as Error).name}`, 0);
        await this.sleep(this.backoff(attempt));
        continue;
      }

      if (res.status === 429 || res.status >= 500) {
        await res.body?.cancel().catch(() => {});
        if (attempt >= this.maxRetries) {
          throw new KalshiPortfolioError(`GET ${path} failed with HTTP ${res.status} after ${attempt + 1} tries`, res.status);
        }
        const retryAfter = Number(res.headers.get("Retry-After"));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : this.backoff(attempt);
        console.log(`[kalshi-portfolio] HTTP ${res.status} on ${path}, retrying in ${Math.round(wait)}ms`);
        await this.sleep(wait);
        continue;
      }

      if (!res.ok) {
        // Read only Kalshi's error code; never surface the body.
        let code: string | undefined;
        try {
          const body = (await res.json()) as { error?: { code?: string }; code?: string };
          code = body?.error?.code ?? body?.code;
        } catch {
          /* ignore */
        }
        throw new KalshiPortfolioError(`GET ${path} failed with HTTP ${res.status}${code ? ` (${code})` : ""}`, res.status, code);
      }
      return (await res.json()) as T;
    }
  }

  private backoff(attempt: number) {
    const d = Math.min(this.baseDelayMs * 2 ** attempt, 30000);
    return d + Math.random() * 0.3 * d;
  }

  /** Follows the cursor to the end. */
  private async paginate<T>(path: PortfolioPath, key: string, query: Query = {}, maxPages = 2000): Promise<T[]> {
    const out: T[] = [];
    let cursor = "";
    for (let page = 0; page < maxPages; page++) {
      const res = await this.get<Record<string, unknown> & { cursor?: string }>(path, { limit: 1000, ...query, cursor });
      const items = (res[key] as T[] | null | undefined) ?? [];
      out.push(...items);
      const next = res.cursor ?? "";
      if (!next || next === cursor || items.length === 0) break;
      cursor = next;
    }
    return out;
  }

  /** All fills, optionally only those after minTs (Unix seconds). */
  getFills(opts: { minTs?: number } = {}): Promise<KalshiFillV2[]> {
    return this.paginate<KalshiFillV2>("/portfolio/fills", "fills", { min_ts: opts.minTs });
  }

  getSettlements(opts: { minTs?: number } = {}): Promise<KalshiSettlementV2[]> {
    return this.paginate<KalshiSettlementV2>("/portfolio/settlements", "settlements", { min_ts: opts.minTs });
  }

  /** Open (unsettled) market positions with a non-zero position. */
  getOpenPositions(): Promise<KalshiMarketPositionV2[]> {
    return this.paginate<KalshiMarketPositionV2>("/portfolio/positions", "market_positions", {
      count_filter: "position",
      settlement_status: "unsettled",
    });
  }

  getBalance(): Promise<KalshiBalanceV2> {
    return this.get<KalshiBalanceV2>("/portfolio/balance");
  }
}
