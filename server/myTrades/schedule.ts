/**
 * @file server/myTrades/schedule.ts
 * @description Runs syncMyTrades() and then the Pick Scorecard sync at 8am,
 * noon, 6pm and 11pm US Eastern.
 * Checks the Eastern wall clock every 30 seconds (so DST is handled), and
 * runs once per slot. If the server was asleep at a slot time, that slot is
 * skipped; the next one still runs.
 */

import { syncMyTrades } from "../services/kalshiSync";
import { syncPicks } from "../picks/service";

export const SYNC_HOURS_ET = [8, 12, 18, 23];
const TZ = "America/New_York";

interface EtParts { y: number; m: number; d: number; hour: number; minute: number }

export function etParts(date: Date): EtParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), hour: get("hour"), minute: get("minute") };
}

/** "2026-12-17T08" style key when `date` is inside the first 5 minutes of a slot, else null. */
export function slotKey(date: Date, hours = SYNC_HOURS_ET): string | null {
  const p = etParts(date);
  if (!hours.includes(p.hour) || p.minute >= 5) return null;
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}T${String(p.hour).padStart(2, "0")}`;
}

/** Next slot start after `from`, found by stepping minute by minute (max 2 days). */
export function nextSlotAt(from: Date, hours = SYNC_HOURS_ET): Date {
  const t = new Date(Math.floor(from.getTime() / 60000) * 60000 + 60000);
  for (let i = 0; i < 2 * 24 * 60; i++) {
    const p = etParts(t);
    if (p.minute === 0 && hours.includes(p.hour)) return t;
    t.setTime(t.getTime() + 60000);
  }
  return t;
}

let timer: NodeJS.Timeout | null = null;
let lastSlot: string | null = null;

export function getNextScheduledSync(): Date | null {
  return timer ? nextSlotAt(new Date()) : null;
}

export function startMyTradesSchedule(): void {
  if (timer) return;
  console.log(`[my-trades] sync scheduled at ${SYNC_HOURS_ET.join(", ")}h ET`);
  timer = setInterval(() => {
    const key = slotKey(new Date());
    if (!key || key === lastSlot) return;
    lastSlot = key;
    // Trades first, so the Pick Scorecard can match picks to fresh fills.
    syncMyTrades({ trigger: "schedule" })
      .catch((err) => console.error("[my-trades] scheduled sync failed:", (err as Error).message))
      .then(() => syncPicks())
      .catch((err) => console.error("[picks] scheduled sync failed:", (err as Error).message));
  }, 30_000);
}

export function stopMyTradesSchedule(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
