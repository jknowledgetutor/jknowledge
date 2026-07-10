import { describe, it, expect } from "vitest"
import { isAdmin } from "./is-admin"

describe("isAdmin", () => {
  it("is true only when publicMetadata.role === 'admin'", () => {
    expect(isAdmin({ publicMetadata: { role: "admin" } })).toBe(true)
  })

  it("is false for a non-admin role", () => {
    expect(isAdmin({ publicMetadata: { role: "user" } })).toBe(false)
    expect(isAdmin({ publicMetadata: { role: "Admin" } })).toBe(false) // case-sensitive
  })

  it("is false when role / metadata is missing", () => {
    expect(isAdmin({ publicMetadata: {} })).toBe(false)
    expect(isAdmin({ publicMetadata: null })).toBe(false)
    expect(isAdmin({})).toBe(false)
  })

  it("is false for null / undefined users (signed-out)", () => {
    expect(isAdmin(null)).toBe(false)
    expect(isAdmin(undefined)).toBe(false)
  })
})
