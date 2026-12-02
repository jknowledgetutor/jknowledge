import { describe, it, expect, vi, beforeAll } from "vitest"

vi.mock("server-only", () => ({}))

describe("signed-token", () => {
  beforeAll(() => { process.env.SUPABASE_SECRET_KEY = "test-secret" })

  it("verifies a token only for the same purpose and value", async () => {
    const { signToken, verifyToken } = await import("./signed-token")
    const t = signToken("mbti-claim", "result-1")
    expect(verifyToken("mbti-claim", "result-1", t)).toBe(true)
    expect(verifyToken("mbti-claim", "result-2", t)).toBe(false)   // other result
    expect(verifyToken("ebook-access", "result-1", t)).toBe(false) // other purpose
    expect(verifyToken("mbti-claim", "result-1", "1")).toBe(false) // the old forgeable value
    expect(verifyToken("mbti-claim", "result-1", null)).toBe(false)
  })

  it("compares strings in constant time without throwing on length mismatch", async () => {
    const { safeEqual } = await import("./signed-token")
    expect(safeEqual("abc", "abc")).toBe(true)
    expect(safeEqual("abc", "abcd")).toBe(false)
  })
})
