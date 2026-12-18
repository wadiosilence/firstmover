import { describe, expect, it, vi } from "vitest";
vi.mock("../../services/kalshiSync", () => ({ syncMyTrades: vi.fn() }));
vi.mock("../../picks/service", () => ({ syncPicks: vi.fn() }));
import { nextSlotAt, slotKey } from "../schedule";

describe("ET schedule", () => {
  it("fires at 8am ET in winter (13:00 UTC)", () => {
    expect(slotKey(new Date("2026-12-17T13:02:00Z"))).toBe("2026-12-17T08");
    expect(slotKey(new Date("2026-12-17T13:10:00Z"))).toBeNull();
  });
  it("fires at 11pm ET in summer (03:00 UTC next day)", () => {
    expect(slotKey(new Date("2026-07-02T03:00:00Z"))).toBe("2026-07-01T23");
  });
  it("finds the next slot", () => {
    expect(nextSlotAt(new Date("2026-12-17T19:58:00Z")).toISOString()).toBe("2026-12-17T23:00:00.000Z"); // 6pm ET
    expect(nextSlotAt(new Date("2026-12-18T04:30:00Z")).toISOString()).toBe("2026-12-18T13:00:00.000Z"); // 8am ET
  });
});
