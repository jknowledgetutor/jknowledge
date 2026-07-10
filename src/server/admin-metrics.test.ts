import { describe, it, expect } from "vitest"
import { summarizeChance, summarizeMbti } from "./admin-metrics"

describe("summarizeChance", () => {
  it("folds grouped counts into a fixed-shape distribution with total", () => {
    const result = summarizeChance([
      { chance: "high", _count: { _all: 5 } },
      { chance: "competitive", _count: { _all: 3 } },
      { chance: "low", _count: { _all: 2 } },
    ])
    expect(result).toEqual({ high: 5, competitive: 3, low: 2, total: 10 })
  })

  it("defaults missing chance levels to 0", () => {
    const result = summarizeChance([{ chance: "high", _count: { _all: 4 } }])
    expect(result).toEqual({ high: 4, competitive: 0, low: 0, total: 4 })
  })

  it("returns all-zero for an empty input", () => {
    expect(summarizeChance([])).toEqual({ high: 0, competitive: 0, low: 0, total: 0 })
  })
})

describe("summarizeMbti", () => {
  it("maps and sorts by count descending", () => {
    const result = summarizeMbti([
      { mbtiType: "INTJ", _count: { _all: 2 } },
      { mbtiType: "ENFP", _count: { _all: 9 } },
      { mbtiType: "ISFJ", _count: { _all: 5 } },
    ])
    expect(result).toEqual([
      { type: "ENFP", count: 9 },
      { type: "ISFJ", count: 5 },
      { type: "INTJ", count: 2 },
    ])
  })

  it("breaks count ties by type name for stable ordering", () => {
    const result = summarizeMbti([
      { mbtiType: "ESTP", _count: { _all: 3 } },
      { mbtiType: "ENTP", _count: { _all: 3 } },
    ])
    expect(result.map((r) => r.type)).toEqual(["ENTP", "ESTP"])
  })

  it("returns empty for empty input", () => {
    expect(summarizeMbti([])).toEqual([])
  })
})
