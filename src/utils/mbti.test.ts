import { describe, it, expect } from "vitest"
import { computeMBTIResult } from "./mbti"
import type { MBTIAnswer, MBTIDimension } from "@/types/mbti"

const a = (dimension: MBTIDimension, likert: 1 | 2 | 3 | 4 | 5, isReverse = false): MBTIAnswer =>
  ({ questionId: 0, dimension, likert, weight: 1, isReverse, responseTimeMs: 0 })

describe("computeMBTIResult ties", () => {
  it("breaks a tie with the user's most recent non-neutral answer in that dimension", () => {
    // EI: +1 (E) then −1 (I) → tie; the latest decisive answer leans I
    const r = computeMBTIResult([a("EI", 2), a("EI", 4), a("SN", 1), a("TF", 1), a("JP", 1)])
    expect(r.type[0]).toBe("I")
    expect(r.undecided ?? []).toEqual([])
  })

  it("does not silently default to E/S/T/J when every answer is neutral", () => {
    const r = computeMBTIResult([a("EI", 3), a("SN", 3), a("TF", 3), a("JP", 3)])
    expect(r.undecided).toEqual(["EI", "SN", "TF", "JP"])
  })

  it("keeps clear results unchanged", () => {
    expect(computeMBTIResult([a("EI", 5), a("SN", 1), a("TF", 5), a("JP", 1)]).type).toBe("ISFJ")
    expect(computeMBTIResult([a("EI", 1, true)]).type[0]).toBe("I")
  })
})

describe("going back in the quiz", () => {
  it("shows the same question again when it returns to the front of the pool", async () => {
    const { pickNextQuestion, updateProgress, initialProgress } = await import("./mbti")
    const q = (id: number, dimension: MBTIDimension) =>
      ({ id, dimension, statement: "", weight: 1, isReverse: false }) as unknown as import("@/types/mbti").MBTIQuestion
    const pool = [q(1, "EI"), q(2, "EI"), q(3, "SN"), q(4, "TF"), q(5, "JP")]
    const progress = initialProgress()

    const first = pickNextQuestion(pool, progress)!
    const after = pool.filter((x) => x.id !== first.id)
    updateProgress(progress, first.dimension, 2, 1, false) // answered, then user presses back

    expect(pickNextQuestion([first, ...after], progress)!.id).toBe(first.id)   // fixed behaviour
    expect(pickNextQuestion([...after, first], progress)!.id).not.toBe(first.id) // old bug
  })
})
