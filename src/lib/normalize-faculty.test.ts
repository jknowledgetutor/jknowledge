import { describe, it, expect } from "vitest"
import {
  normalizeProgram,
  campusLabel,
  trackKey,
  joinLabel,
  displayProgram,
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

// Real program strings from the DB (มข.) that used to collapse to the same
// label via normalizeProgram — users saw 5+ identical rows with different scores.
describe("displayProgram", () => {
  it("keeps the major that follows the parenthesised field", () => {
    expect(displayProgram("วิทยาศาสตรบัณฑิต (สาธารณสุขศาสตร์) สาธารณสุขศาสตร์ วิชาเอก : อนามัยสิ่งแวดล้อม"))
      .toBe("สาธารณสุขศาสตร์ · อนามัยสิ่งแวดล้อม")
    expect(displayProgram("วิทยาศาสตรบัณฑิต (สาธารณสุขศาสตร์) สาธารณสุขศาสตร์ วิชาเอก : อาชีวอนามัยและความปลอดภัย"))
      .toBe("สาธารณสุขศาสตร์ · อาชีวอนามัยและความปลอดภัย")
    expect(displayProgram("วิทยาศาสตรบัณฑิต (สถิติและวิทยาการข้อมูล) สถิติศาสตร์"))
      .toBe("สถิติและวิทยาการข้อมูล · สถิติศาสตร์")
    expect(displayProgram("วิทยาศาสตรบัณฑิต (การประมง) การประมง แผนที่ 2")).toBe("การประมง · แผนที่ 2")
  })

  it("drops the tail when it only repeats the field", () => {
    expect(displayProgram("วิทยาศาสตรบัณฑิต (เกษตรศาสตร์) เกษตรศาสตร์")).toBe("เกษตรศาสตร์")
    expect(displayProgram("วิทยาศาสตรบัณฑิต (สถิติและวิทยาการข้อมูล) สถิติและวิทยาการข้อมูล"))
      .toBe("สถิติและวิทยาการข้อมูล")
  })

  it("strips repeated degree names and program-type parens, keeping the major", () => {
    expect(displayProgram(
      "บริหารธุรกิจบัณฑิต (หลักสูตรนานาชาติ) บริหารธุรกิจบัณฑิต (หลักสูตรนานาชาติ) วิชาเอกการตลาดระหว่างประเทศ"
    )).toBe("การตลาดระหว่างประเทศ · หลักสูตรนานาชาติ")
    expect(displayProgram("บริหารธุรกิจบัณฑิต (หลักสูตรนานาชาติ) ธุรกิจสากล")).toBe("ธุรกิจสากล · หลักสูตรนานาชาติ")
  })

  it("only removes the field as a whole word, never inside a longer major", () => {
    expect(displayProgram(
      "การจัดการบัณฑิต (การจัดการนวัตกรรม) การจัดการบัณฑิต การจัดการนวัตกรรม วิชาเอกการจัดการนวัตกรรมชีวภาพ"
    )).toBe("การจัดการนวัตกรรม · การจัดการนวัตกรรมชีวภาพ")
  })

  it("collapses a duplicated name and messy whitespace", () => {
    expect(displayProgram("บัญชีบัณฑิต บัญชีบัณฑิต")).toBe("บัญชีบัณฑิต")
    expect(displayProgram("บัญชีบัณฑิต   บัญชี ")).toBe("บัญชีบัณฑิต บัญชี")
  })

  it("uses the program name when the parens only hold a program type", () => {
    expect(displayProgram("หลักสูตรวิทยาศาสตรบัณฑิต สาขาวิชาวิทยาศาสตร์ชีวการแพทย์ (นานาชาติ)"))
      .toBe("วิทยาศาสตร์ชีวการแพทย์ · หลักสูตรนานาชาติ")
    expect(displayProgram("ภูมิสถาปัตยกรรมศาสตรบัณฑิต (โครงการพิเศษ)")).toBe("ภูมิสถาปัตยกรรมศาสตรบัณฑิต · โครงการพิเศษ")
  })

  it("keeps the degree abbreviation when the field is in parens, so วท.บ./ศษ.บ. differ", () => {
    expect(displayProgram("วท.บ.(ฟิสิกส์)")).toBe("ฟิสิกส์ (วท.บ.)")
    expect(displayProgram("ศษ.บ.(ฟิสิกส์)")).toBe("ฟิสิกส์ (ศษ.บ.)")
  })

  it("matches normalizeProgram for abbreviated degrees and empty input", () => {
    expect(displayProgram("วท.บ. สาขาวิชาเกษตรศาสตร์")).toBe("เกษตรศาสตร์")
    expect(displayProgram(null)).toBe("")
  })
})

describe("joinLabel", () => {
  it("skips parts already contained in an earlier part", () => {
    expect(joinLabel(["วิทยาลัยนานาชาติ", "ธุรกิจสากล · หลักสูตรนานาชาติ", "หลักสูตรนานาชาติ", undefined]))
      .toBe("วิทยาลัยนานาชาติ · ธุรกิจสากล · หลักสูตรนานาชาติ")
  })

  it("keeps distinct parts and drops empties", () => {
    expect(joinLabel(["คณะวิทยาศาสตร์", "ฟิสิกส์", "", null, "ภาคพิเศษ"])).toBe("คณะวิทยาศาสตร์ · ฟิสิกส์ · ภาคพิเศษ")
  })
})

// Real `detail` strings from programs that list several admission tracks in one year.
describe("trackKey", () => {
  it("maps format variants of the same numbered track to one key", () => {
    const variants = [
      "รอบที่ 3 Admission รูปแบบที่ 1",
      "โครงการรอบที่ 3 Admission รูปแบบที่ 1",
      "admission (แบบที่ 1)",
      "เกณฑ์การคัดเลือกรูปแบบที่ 1",
      "โครงการคัดเลือกบุคคลเข้าศึกษาระดับปริญญาตรี รอบที่ 3 Admission รูปแบบ 1",
    ]
    expect(new Set(variants.map(trackKey))).toEqual(new Set(["รูปแบบ1"]))
    expect(trackKey("รอบที่ 3 Admission รูปแบบที่ 2")).toBe("รูปแบบ2")
  })

  it("treats generic admission boilerplate as the default track", () => {
    for (const d of ["", "Admission", "Admissions", "รอบแอดมิชชัน", "รับผ่านระบบ Admission",
      "การคัดเลือกผ่านระบบกลาง Admissions", "Admission 1",
      "โครงการการคัดเลือกบุคคลเข้าศึกษาระดับปริญญาตรี รอบที่ 3 รับตรงร่วมกัน (Admission 1)"]) {
      expect(trackKey(d)).toBe("")
    }
  })

  it("keeps meaningful track names and normalises exam names", () => {
    expect(trackKey("Admission รูปแบบใช้ผลคะแนนสอบ A-Level"))
      .toBe(trackKey("รอบที่ 3 Admission รูปแบบใช้ผลคะแนนสอบ A-Level"))
    expect(trackKey("การคัดเลือกผ่านระบบกลาง Admissions (สำหรับวุฒิอาชีวศึกษา)")).toBe("สำหรับวุฒิอาชีวศึกษา")
    expect(trackKey("Admission รูปแบบใช้ผลคะแนนสอบ TGAT/TPAT")).not.toBe(trackKey("Admission รูปแบบใช้ผลคะแนนสอบ A-Level"))
  })
})

describe("campusLabel", () => {
  it("hides main-campus values", () => {
    for (const c of ["วิทยาเขตหลัก", "หลัก", "", null, undefined]) expect(campusLabel(c)).toBe("")
  })
  it("keeps values that already name the place, prefixes bare place names", () => {
    expect(campusLabel("วิทยาเขตเชียงใหม่")).toBe("วิทยาเขตเชียงใหม่")
    expect(campusLabel("ศูนย์รังสิต")).toBe("ศูนย์รังสิต")
    expect(campusLabel("วิทยาลัยพยาบาลบรมราชชนนี กรุงเทพ")).toBe("วิทยาลัยพยาบาลบรมราชชนนี กรุงเทพ")
    expect(campusLabel("สนามจันทร์")).toBe("วิทยาเขตสนามจันทร์")
  })
})
