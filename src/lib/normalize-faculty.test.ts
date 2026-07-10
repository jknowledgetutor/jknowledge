import { describe, it, expect } from "vitest"
import {
  normalizeProgram,
  normalizeMajor,
  normalizeDetail,
  looseProgram,
  looseFacultyKey,
} from "./normalize-faculty"

describe("normalizeProgram", () => {
  it("strips a degree abbreviation and the สาขาวิชา/สาขา prefix", () => {
    expect(normalizeProgram("วท.บ. สาขาวิชาเกษตรศาสตร์")).toBe("เกษตรศาสตร์")
    expect(normalizeProgram("ค.บ. หลักสูตรปกติ")).toBe("หลักสูตรปกติ")
  })

  it("extracts the parenthetical specialty when there is no abbreviation prefix", () => {
    expect(normalizeProgram("วิทยาศาสตรบัณฑิต (เกษตรศาสตร์) เกษตรศาสตร์")).toBe("เกษตรศาสตร์")
  })

  it("returns empty string for a bare degree abbreviation", () => {
    expect(normalizeProgram("พ.บ.")).toBe("")
  })

  it("handles null / undefined / empty input", () => {
    expect(normalizeProgram(null)).toBe("")
    expect(normalizeProgram(undefined)).toBe("")
    expect(normalizeProgram("")).toBe("")
  })
})

describe("normalizeMajor", () => {
  it("strips the วิชาเอก / เอก prefix", () => {
    expect(normalizeMajor("วิชาเอกพืชสวน")).toBe("พืชสวน")
  })

  it("keeps the tail after an embedded วิชาเอก marker", () => {
    expect(normalizeMajor("เกษตรศาสตร์ วิชาเอกพืชสวน แผนที่ 1")).toBe("พืชสวน แผนที่ 1")
  })

  it("passes through a value that has no major markers", () => {
    expect(normalizeMajor("หลักสูตรนานาชาติ")).toBe("หลักสูตรนานาชาติ")
  })

  it("handles nullish input", () => {
    expect(normalizeMajor(null)).toBe("")
  })
})

describe("normalizeDetail", () => {
  it("drops admission-method boilerplate", () => {
    expect(normalizeDetail("Admission1")).toBe("")
    expect(normalizeDetail("ใช้คะแนน TGAT")).toBe("")
    expect(normalizeDetail("การรับตรงร่วมกัน")).toBe("")
  })

  it("extracts the program-type keyword when the detail starts with the faculty name", () => {
    expect(
      normalizeDetail("คณะวิทยาศาสตร์ เทคโนโลยีสารสนเทศ (โครงการพิเศษ)", "คณะวิทยาศาสตร์")
    ).toBe("โครงการพิเศษ")
  })

  it("pulls the major out of a การรับตรงร่วมกัน (รหัส ...) string", () => {
    expect(normalizeDetail("การรับตรงร่วมกัน (รหัส 431613124-เศรษฐศาสตร์)")).toBe("เศรษฐศาสตร์")
  })

  it("passes through a clean program-type value", () => {
    expect(normalizeDetail("โครงการพิเศษ")).toBe("โครงการพิเศษ")
  })
})

describe("looseProgram", () => {
  it("strips the หลักสูตร prefix and a default ภาคปกติ suffix", () => {
    expect(looseProgram("หลักสูตรวิศวกรรมโยธา ภาคปกติ", "")).toBe("วิศวกรรมโยธา")
  })

  it("removes an embedded university name from the tail", () => {
    expect(looseProgram("แพทยศาสตรบัณฑิต จุฬาลงกรณ์มหาวิทยาลัย", "จุฬาลงกรณ์มหาวิทยาลัย"))
      .toBe("แพทยศาสตรบัณฑิต")
  })

  it("keeps distinguishing program types like นานาชาติ", () => {
    expect(looseProgram("วิศวกรรมโยธา หลักสูตรนานาชาติ", "")).toBe("วิศวกรรมโยธา หลักสูตรนานาชาติ")
  })
})

describe("looseFacultyKey", () => {
  it("treats wording drift (หลักสูตร prefix + embedded uni) as the same faculty", () => {
    const uni = "มหาวิทยาลัยขอนแก่น"
    const a = looseFacultyKey(
      { name: "คณะแพทยศาสตร์", program: "แพทยศาสตรบัณฑิต", majorName: null, detail: null },
      uni
    )
    const b = looseFacultyKey(
      {
        name: "คณะแพทยศาสตร์",
        program: "หลักสูตรแพทยศาสตรบัณฑิต มหาวิทยาลัยขอนแก่น",
        majorName: null,
        detail: null,
      },
      uni
    )
    expect(a).toBe(b)
  })

  it("keeps genuinely different majors apart", () => {
    const uni = "มหาวิทยาลัยขอนแก่น"
    const civil = looseFacultyKey(
      { name: "คณะวิศวกรรมศาสตร์", program: "วิศวกรรมโยธา", majorName: null, detail: null },
      uni
    )
    const elec = looseFacultyKey(
      { name: "คณะวิศวกรรมศาสตร์", program: "วิศวกรรมไฟฟ้า", majorName: null, detail: null },
      uni
    )
    expect(civil).not.toBe(elec)
  })
})
