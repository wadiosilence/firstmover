/**
 * @file server/picks/sheet.ts
 * @description Reads the "Picks" tab of GOOGLE_SHEET_ID and writes the
 * grader's columns (J-Q) back to it, using the same service account as the
 * My Trades export. Only ever touches the Picks tab; the task that logs picks
 * owns columns A-I; only their header (row 1) is ever written here.
 */

import { getAccessToken, loadServiceAccount } from "../myTrades/sheetsExport";
import { PICKS_GRADE_HEADER, PICKS_INPUT_HEADER } from "@shared/picks";

export const PICKS_TAB = "Picks";

export function picksSheetConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.GOOGLE_SHEET_ID && env.GOOGLE_SERVICE_ACCOUNT_JSON);
}

async function sheetBase(): Promise<{ base: string; auth: Record<string, string> }> {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) throw new Error("GOOGLE_SHEET_ID is not set");
  const token = await getAccessToken(loadServiceAccount());
  return {
    base: `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values`,
    auth: { Authorization: `Bearer ${token}` },
  };
}

/** All rows of the Picks tab (A:I), header excluded. Row i of the result is sheet row i + 2. */
export async function readPicksTab(): Promise<unknown[][]> {
  const { base, auth } = await sheetBase();
  const res = await fetch(
    `${base}/${encodeURIComponent(`${PICKS_TAB}!A2:I`)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`,
    { headers: auth },
  );
  if (!res.ok) throw new Error(`Couldn't read the "${PICKS_TAB}" tab (HTTP ${res.status}). Does the sheet have a tab named ${PICKS_TAB}?`);
  return ((await res.json()) as { values?: unknown[][] }).values ?? [];
}

/**
 * Writes the grader's columns for sheet rows 2..(cells.length + 1) in one
 * call, plus the header for columns A-Q in row 1.
 */
export async function writeGrades(cells: (string | number)[][]): Promise<void> {
  if (cells.length === 0) return;
  const { base, auth } = await sheetBase();
  const res = await fetch(`${base}:batchUpdate`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify({
      valueInputOption: "RAW",
      data: [
        { range: `${PICKS_TAB}!A1:Q1`, values: [[...PICKS_INPUT_HEADER, ...PICKS_GRADE_HEADER]] },
        { range: `${PICKS_TAB}!J2:Q${cells.length + 1}`, values: cells },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Writing grades to the "${PICKS_TAB}" tab failed (HTTP ${res.status})`);
}
