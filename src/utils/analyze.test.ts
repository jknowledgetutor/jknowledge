import { describe, it, expect } from "vitest"
import { calculateAdmissionChance, calculateTrend, CHANCE_CONFIG } from "./analyze"
import type { YearlyScore } from "@/types/tcas"

describe("calculateAdmissionChance", () => {
  // min = 60, avg = 75
  it("returns 'high' when score is at or above the average", () => {
    expect(calculateAdmissionChance(75, 60, 75)).toBe("high")
    expect(calculateAdmissionChance(90, 60, 75)).toBe("high")
  })

  it("returns 'competitive' when score is between min (inclusive) and avg", () => {
    expect(calculateAdmissionChance(60, 60, 75)).toBe("competitive")
    expect(calculateAdmissionChance(74.9, 60, 75)).toBe("competitive")
  })

  it("returns 'low' when score is below the minimum", () => {
    expect(calculateAdmissionChance(59.9, 60, 75)).toBe("low")
    expect(calculateAdmissionChance(0, 60, 75)).toBe("low")
  })

  it("treats the avg boundary as 'high' and the min boundary as 'competitive'", () => {
    // Exact boundaries are the classic off-by-one risk for this gate.
    expect(calculateAdmissionChance(75, 60, 75)).toBe("high")
    expect(calculateAdmissionChance(60, 60, 75)).toBe("competitive")
  })
})

describe("calculateTrend", () => {
  const score = (year: number, minScore: number): YearlyScore => ({
    year,
    minScore,
    avgScore: minScore + 5,
  })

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
