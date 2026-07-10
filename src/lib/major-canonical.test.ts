import { describe, it, expect } from "vitest"
import {
  getCanonicalMajorKey,
  majorSlugFromKey,
  majorSlugFromFaculty,
  parseMajorSlug,
  formatMajorLabel,
} from "./major-canonical"

describe("getCanonicalMajorKey", () => {
  it("uses majorName as the specialty when present", () => {
    const key = getCanonicalMajorKey({
      name: "คณะวิศวกรรมศาสตร์",
      program: "วิศวกรรมศาสตรบัณฑิต",
      majorName: "วิศวกรรมโยธา",
    })
    expect(key).toBe("คณะวิศวกรรมศาสตร์__วิศวกรรมโยธา")
  })

  it("falls back to the normalized program when majorName is absent", () => {
    // "วศ.บ. สาขาวิชาวิศวกรรมไฟฟ้า" normalizes to "วิศวกรรมไฟฟ้า"
    const key = getCanonicalMajorKey({
      name: "คณะวิศวกรรมศาสตร์",
      program: "วศ.บ. สาขาวิชาวิศวกรรมไฟฟ้า",
      majorName: null,
    })
    expect(key).toBe("คณะวิศวกรรมศาสตร์__วิศวกรรมไฟฟ้า")
  })

  it("separates the same faculty name into different keys by specialty", () => {
    const civil = getCanonicalMajorKey({ name: "คณะวิศวกรรมศาสตร์", majorName: "วิศวกรรมโยธา" })
    const elec = getCanonicalMajorKey({ name: "คณะวิศวกรรมศาสตร์", majorName: "วิศวกรรมไฟฟ้า" })
    expect(civil).not.toBe(elec)
  })

  it("yields a name-only key when there is no specialty signal", () => {
    const key = getCanonicalMajorKey({ name: "คณะนิติศาสตร์", program: "น.บ.", majorName: null })
    expect(key).toBe("คณะนิติศาสตร์")
  })

  it("collapses inconsistent whitespace in the name", () => {
    const key = getCanonicalMajorKey({ name: "คณะ   แพทยศาสตร์ ", majorName: null, program: "" })
    expect(key).toBe("คณะ แพทยศาสตร์")
  })
})

describe("slug round-trip", () => {
  it("parseMajorSlug inverts majorSlugFromKey for a key with specialty", () => {
    const key = "คณะวิศวกรรมศาสตร์__วิศวกรรมโยธา"
    const parts = parseMajorSlug(majorSlugFromKey(key))
    expect(parts).toEqual({ name: "คณะวิศวกรรมศาสตร์", specialty: "วิศวกรรมโยธา" })
  })

  it("parseMajorSlug inverts a name-only slug", () => {
    const parts = parseMajorSlug(majorSlugFromKey("คณะนิติศาสตร์"))
    expect(parts).toEqual({ name: "คณะนิติศาสตร์", specialty: null })
  })

  it("majorSlugFromFaculty produces a slug that parses back to the right parts", () => {
    const slug = majorSlugFromFaculty({
      name: "คณะวิศวกรรมศาสตร์",
      program: "วิศวกรรมศาสตรบัณฑิต",
      majorName: "วิศวกรรมโยธา",
    })
    expect(parseMajorSlug(slug)).toEqual({
      name: "คณะวิศวกรรมศาสตร์",
      specialty: "วิศวกรรมโยธา",
    })
  })

  it("returns null for a malformed percent-encoded slug", () => {
    expect(parseMajorSlug("%E0%A8")).toBeNull()
  })

  it("returns null for an empty slug", () => {
    expect(parseMajorSlug("")).toBeNull()
    expect(parseMajorSlug("   ")).toBeNull()
  })
})

describe("formatMajorLabel", () => {
  it("joins specialty and name with a middot when specialty exists", () => {
    expect(formatMajorLabel({ name: "คณะวิศวกรรมศาสตร์", specialty: "วิศวกรรมโยธา" }))
      .toBe("วิศวกรรมโยธา · คณะวิศวกรรมศาสตร์")
  })

  it("shows the name alone when there is no specialty", () => {
    expect(formatMajorLabel({ name: "คณะนิติศาสตร์", specialty: null })).toBe("คณะนิติศาสตร์")
  })
})
