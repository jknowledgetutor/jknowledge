import { describe, it, expect } from "vitest"
import { calculateWeightedScore, getSubjectGroup, getSubjectMax, weightsToSubjects } from "./subjects"

describe("grade subjects (GPAX / GPA กลุ่มสาระ, 0–4 scale)", () => {
  it("knows grade keys are out of 4 and test keys out of 100", () => {
    expect(getSubjectMax("gpax")).toBe(4)
    expect(getSubjectMax("gpa22")).toBe(4)
    expect(getSubjectMax("gpax5_score")).toBe(4)
    expect(getSubjectMax("tgat")).toBe(100)
    expect(getSubjectMax("a_lv_61")).toBe(100)
    expect(getSubjectGroup("gpa23")).toBe("GPA")
  })

  it("scales each subject by its own maximum", () => {
    // Real weights: มมส. วิทยาการคอมพิวเตอร์ รอบ 3 รูปแบบที่ 2 (TCAS70)
    const subjects = weightsToSubjects({ gpax: 20, gpa22: 60, gpa23: 20 })
    // GPAX 4.00, คณิต 3.00, วิทย์ 2.00 → 20·1 + 60·0.75 + 20·0.5 = 75
    expect(calculateWeightedScore(subjects, { gpax: "4", gpa22: "3", gpa23: "2" })).toBeCloseTo(75)
  })

  it("keeps the 0–100 maths unchanged for test scores", () => {
    const subjects = weightsToSubjects({ tgat: 40, tpat3: 60 })
    expect(calculateWeightedScore(subjects, { tgat: "80", tpat3: "70" })).toBeCloseTo(74)
  })

  it("caps an out-of-range entry at the subject maximum", () => {
    const subjects = weightsToSubjects({ gpax: 100 })
    expect(calculateWeightedScore(subjects, { gpax: "3.5" })).toBeCloseTo(87.5)
    expect(calculateWeightedScore(subjects, { gpax: "87" })).toBeCloseTo(100)
  })
})
