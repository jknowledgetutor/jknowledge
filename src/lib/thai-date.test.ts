import { describe, it, expect } from "vitest"
import { formatThaiDateTime, shiftDayKey, thaiDayKey, thaiDayStart } from "./thai-date"

describe("thai-date", () => {
  // 2026-12-01 20:30 UTC = 2026-12-02 03:30 in Thailand
  const lateUtc = new Date("2026-12-01T20:30:00Z")

  it("buckets a moment into its Thai calendar day", () => {
    expect(thaiDayKey(lateUtc)).toBe("2026-12-02")
    expect(thaiDayKey(new Date("2026-12-01T16:59:59Z"))).toBe("2026-12-01")
  })

  it("formats the time in Thai time regardless of the runtime zone", () => {
    expect(formatThaiDateTime(lateUtc)).toContain("03:30")
  })

  it("finds the UTC start of a Thai day and shifts day keys", () => {
    expect(thaiDayStart("2026-12-02").toISOString()).toBe("2026-12-01T17:00:00.000Z")
    expect(shiftDayKey("2026-03-01", 1)).toBe("2026-02-28")
    expect(shiftDayKey("2026-12-02", 29)).toBe("2026-11-03")
  })
})
