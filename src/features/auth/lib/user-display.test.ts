import { describe, it, expect } from "vitest"
import { getUserDisplay } from "./user-display"

describe("getUserDisplay", () => {
  it("prefers first/last set by our form", () => {
    const d = getUserDisplay({ email: "a@x.th", user_metadata: { first_name: "สมชาย", last_name: "ใจดี", full_name: "Somchai J" } })
    expect(d).toMatchObject({ fullName: "สมชาย ใจดี", givenName: "สมชาย", initials: "ส" })
  })

  it("falls back to Google's full_name and picture", () => {
    const d = getUserDisplay({ email: "a@x.th", user_metadata: { full_name: "Jane Doe", picture: "https://img" } })
    expect(d).toMatchObject({ firstName: "", fullName: "Jane Doe", givenName: "Jane", initials: "J", avatarUrl: "https://img" })
  })

  it("handles empty metadata", () => {
    expect(getUserDisplay({ email: "bob@x.th", user_metadata: {} })).toMatchObject({ fullName: "", givenName: "", initials: "B", avatarUrl: null })
  })
})
