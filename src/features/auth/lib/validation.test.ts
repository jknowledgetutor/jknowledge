import { describe, it, expect } from "vitest"
import { getSafeRedirect, withRedirect } from "./validation"

describe("getSafeRedirect", () => {
  it("keeps same-origin paths, including query and hash", () => {
    expect(getSafeRedirect("/dashboard")).toBe("/dashboard")
    expect(getSafeRedirect("/analyze?id=1#result")).toBe("/analyze?id=1#result")
  })

  it("rejects anything that resolves to another origin", () => {
    for (const evil of [
      "//evil.com",
      "/\\evil.com",
      "/\\/evil.com",
      "/\t/evil.com",
      "https://evil.com",
      "javascript:alert(1)",
      "evil.com",
    ]) {
      expect(getSafeRedirect(evil), evil).toBe("/")
    }
  })

  it("keeps encoded backslashes harmless (they stay on our origin)", () => {
    expect(getSafeRedirect("/%5Cevil.com")).toBe("/%5Cevil.com")
  })

  it("skips auth routes and empty input", () => {
    expect(getSafeRedirect("/sign-in")).toBe("/")
    expect(getSafeRedirect("/sign-up?x=1")).toBe("/")
    expect(getSafeRedirect("")).toBe("/")
    expect(getSafeRedirect(null)).toBe("/")
  })

  it("withRedirect never carries an unsafe target", () => {
    expect(withRedirect("/sign-in", "/\\evil.com")).toBe("/sign-in")
    expect(withRedirect("/sign-in", "/dashboard")).toBe("/sign-in?redirect_url=%2Fdashboard")
  })
})
