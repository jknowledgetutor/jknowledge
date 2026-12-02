import { describe, it, expect } from "vitest"
import { isAdmin } from "./is-admin"

describe("isAdmin", () => {
  it("is true only when app_metadata.role === 'admin'", () => {
    expect(isAdmin({ app_metadata: { role: "admin" } })).toBe(true)
  })

  it("is false for a non-admin role", () => {
    expect(isAdmin({ app_metadata: { role: "user" } })).toBe(false)
    expect(isAdmin({ app_metadata: { role: "Admin" } })).toBe(false) // case-sensitive
  })

  it("is false when role / metadata is missing", () => {
    expect(isAdmin({ app_metadata: {} })).toBe(false)
    expect(isAdmin({ app_metadata: null })).toBe(false)
    expect(isAdmin({})).toBe(false)
  })

  it("is false for null / undefined users (signed-out)", () => {
    expect(isAdmin(null)).toBe(false)
    expect(isAdmin(undefined)).toBe(false)
  })
})
