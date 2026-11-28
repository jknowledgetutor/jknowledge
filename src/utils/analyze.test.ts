import { describe, it, expect } from "vitest"
import {
  buildAdmissionResult,
  calculateAdmissionChance,
  calculateTrend,
  CHANCE_CONFIG,
  getHighChanceThreshold,
} from "./analyze"
import type { FacultyWithScores, YearlyScore } from "@/types/tcas"

const score = (year: number, minScore: number): YearlyScore => ({ year, minScore })

describe("getHighChanceThreshold", () => {
  it("is the highest min score of the 3 most recent years", () => {
    // 2565 (90) is outside the window and must be ignored.
    const scores = [score(2565, 90), score(2566, 70), score(2567, 75), score(2568, 72)]
    expect(getHighChanceThreshold(scores)).toBe(75)
  })

  it("is order-independent", () => {
    expect(getHighChanceThreshold([score(2568, 72), score(2566, 70), score(2567, 75)])).toBe(75)
  })

  it("is null with fewer than two years of data", () => {
    expect(getHighChanceThreshold([])).toBeNull()
    expect(getHighChanceThreshold([score(2568, 60)])).toBeNull()
  })

  it("works with exactly two years", () => {
    expect(getHighChanceThreshold([score(2567, 61), score(2568, 60)])).toBe(61)
  })
})

describe("calculateAdmissionChance", () => {
  // latest min = 60, high threshold = 68
  it("returns 'high' at or above the threshold", () => {
    expect(calculateAdmissionChance(68, 60, 68)).toBe("high")
    expect(calculateAdmissionChance(90, 60, 68)).toBe("high")
  })

  it("returns 'competitive' between latest min (inclusive) and the threshold", () => {
    expect(calculateAdmissionChance(60, 60, 68)).toBe("competitive")
    expect(calculateAdmissionChance(67.9, 60, 68)).toBe("competitive")
  })

  it("returns 'low' below the latest min", () => {
    expect(calculateAdmissionChance(59.9, 60, 68)).toBe("low")
    expect(calculateAdmissionChance(0, 60, 68)).toBe("low")
  })

  it("never returns 'high' when there is no threshold (single year of data)", () => {
    expect(calculateAdmissionChance(99, 60, null)).toBe("competitive")
    expect(calculateAdmissionChance(50, 60, null)).toBe("low")
  })
})

describe("buildAdmissionResult", () => {
  const faculty = (scores: YearlyScore[]) => ({ scores }) as unknown as FacultyWithScores

  it("returns null when the faculty has no scores", () => {
    expect(buildAdmissionResult(faculty([]), 70)).toBeNull()
  })

  it("uses the latest year for min/gap and the 3-year window for the threshold", () => {
    const r = buildAdmissionResult(faculty([score(2566, 70), score(2568, 65), score(2567, 74)]), 72)!
    expect(r.latestYear).toBe(2568)
    expect(r.latestMinScore).toBe(65)
    expect(r.gap).toBe(7)
    expect(r.highChanceThreshold).toBe(74)
    expect(r.chance).toBe("competitive")
  })
})

describe("calculateTrend", () => {

  it("returns 'stable' with fewer than two years of data", () => {
    expect(calculateTrend([])).toBe("stable")
    expect(calculateTrend([score(2568, 50)])).toBe("stable")
  })

  it("compares only the two most recent years, ignoring older history", () => {
    // Big swings in older years must not change the verdict — only 2568 vs 2569.
    const scores = [score(2564, 90), score(2565, 10), score(2568, 50), score(2569, 60)]
    expect(calculateTrend(scores)).toBe("rising")
  })

  it("is order-independent (sorts by year before comparing)", () => {
    const unsorted = [score(2569, 40), score(2568, 60)]
    expect(calculateTrend(unsorted)).toBe("falling")
  })

  it("uses a ±1.5 dead-band so tiny moves stay 'stable'", () => {
    expect(calculateTrend([score(2568, 50), score(2569, 51.5)])).toBe("stable")
    expect(calculateTrend([score(2568, 50), score(2569, 51.6)])).toBe("rising")
    expect(calculateTrend([score(2568, 50), score(2569, 48.4)])).toBe("falling")
  })
})

describe("CHANCE_CONFIG", () => {
  it("never uses a red palette for 'low' chance (DESIGN.md: no red alarm)", () => {
    const cfg = CHANCE_CONFIG.low
    const allClasses = `${cfg.bg} ${cfg.text} ${cfg.border}`
    expect(allClasses).not.toMatch(/red/)
  })

  it("has a config entry for every chance level", () => {
    for (const level of ["high", "competitive", "low"] as const) {
      expect(CHANCE_CONFIG[level].label).toBeTruthy()
    }
  })
})
