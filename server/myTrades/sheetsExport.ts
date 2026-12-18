/**
 * @file server/myTrades/sheetsExport.ts
 * @description Optional (SHEETS_EXPORT=on): appends fills and settlements not
 * yet exported to the "Fills" tab of GOOGLE_SHEET_ID, using the service
 * account in GOOGLE_SERVICE_ACCOUNT_JSON. Only ever reads or appends to the
 * Fills tab; never touches any other tab. Rows are marked exported only after
 * Google accepts the append, so a failed run is retried next time.
 */

import crypto from "crypto";
import { asc, inArray, isNull } from "drizzle-orm";
import { db } from "../db";
import { kalshiFills, kalshiSettlements } from "@shared/models/kalshiTrades";
import { computeSettledPnl } from "@shared/myTrades";

const TAB = "Fills";
export const SHEET_HEADER = ["Type", "ID", "Ticker", "Side", "Action", "Count", "Price", "Fee", "Payout", "P&L", "Time"];

export function sheetsExportEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.SHEETS_EXPORT ?? "").toLowerCase() === "on";
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

export async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const aud = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/spreadsheets", aud, iat: now, exp: now + 3600 }),
  );
  const sig = b64url(crypto.sign("sha256", Buffer.from(`${header}.${claims}`), sa.private_key));
  const res = await fetch(aud, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${sig}` }),
  });
  if (!res.ok) throw new Error(`Google token request failed with HTTP ${res.status}`);
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error("Google token response had no access_token");
  return body.access_token;
}

export function loadServiceAccount(): ServiceAccount {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not set");
  let sa: ServiceAccount;
  try {
    sa = JSON.parse(raw);
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON");
  }
  if (!sa.client_email || !sa.private_key) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is missing client_email or private_key");
  return sa;
}

const iso = (d: Date) => d.toISOString();

export async function exportNewRowsToSheet(): Promise<{ fills: number; settlements: number }> {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) throw new Error("GOOGLE_SHEET_ID is not set");

  const newFills = await db.select().from(kalshiFills).where(isNull(kalshiFills.exportedToSheetAt)).orderBy(asc(kalshiFills.createdTime));
  const newSettlements = await db
    .select()
    .from(kalshiSettlements)
    .where(isNull(kalshiSettlements.exportedToSheetAt))
    .orderBy(asc(kalshiSettlements.settledTime));
  if (newFills.length === 0 && newSettlements.length === 0) return { fills: 0, settlements: 0 };

  // P&L for settlements needs the market's fills.
  const tickers = Array.from(new Set(newSettlements.map((s) => s.ticker)));
  const settlementFills = tickers.length
    ? await db.select().from(kalshiFills).where(inArray(kalshiFills.ticker, tickers))
    : [];
  const fillLite = settlementFills.map((f) => ({ ticker: f.ticker, side: f.side as "yes" | "no", count: f.count, price: f.price, fee: f.fee, createdTime: iso(f.createdTime) }));

  const rows: (string | number)[][] = [
    ...newFills.map((f) => ["fill", f.fillId, f.ticker, f.side, f.action ?? "", f.count, f.price, f.fee, "", "", iso(f.createdTime)]),
    ...newSettlements.map((s) => {
      const p = computeSettledPnl(
        { ...s, side: s.side as "yes" | "no", eventTicker: s.eventTicker, settledTime: iso(s.settledTime) },
        fillLite,
      );
      return ["settlement", s.ticker, s.ticker, s.side, s.marketResult, s.count, p.avgCost ?? "", p.fees, p.payout, p.pnl, iso(s.settledTime)];
    }),
  ];

  const token = await getAccessToken(loadServiceAccount());
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values`;
  const auth = { Authorization: `Bearer ${token}` };

  // Read what's already on the tab (Type + ID columns) so rows are never
  // appended twice, even when two databases (Replit dev and published) both
  // export to the same sheet.
  const existingRes = await fetch(`${base}/${encodeURIComponent(`${TAB}!A:B`)}`, { headers: auth });
  if (!existingRes.ok) throw new Error(`Couldn't read the "${TAB}" tab (HTTP ${existingRes.status}). Does the sheet have a tab named ${TAB}, shared with the service account?`);
  const existing = ((await existingRes.json()) as { values?: string[][] }).values ?? [];
  const seen = new Set(existing.map((r) => `${r[0] ?? ""}|${r[1] ?? ""}`));
  const fresh = rows.filter((r) => !seen.has(`${r[0]}|${r[1]}`));
  if (existing.length === 0) fresh.unshift(SHEET_HEADER);
  rows.length = 0;
  rows.push(...fresh);

  const append = rows.length === 0 ? null : await fetch(
    `${base}/${encodeURIComponent(`${TAB}!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ values: rows }) },
  );
  if (append && !append.ok) throw new Error(`Appending to the "${TAB}" tab failed (HTTP ${append.status})`);

  const now = new Date();
  if (newFills.length)
    for (let i = 0; i < newFills.length; i += 500)
      await db.update(kalshiFills).set({ exportedToSheetAt: now }).where(inArray(kalshiFills.fillId, newFills.slice(i, i + 500).map((f) => f.fillId)));
  if (newSettlements.length)
    await db.update(kalshiSettlements).set({ exportedToSheetAt: now }).where(inArray(kalshiSettlements.ticker, newSettlements.map((s) => s.ticker)));
  return {
    fills: rows.filter((r) => r[0] === "fill").length,
    settlements: rows.filter((r) => r[0] === "settlement").length,
  };
}
