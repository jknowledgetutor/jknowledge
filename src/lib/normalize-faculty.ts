/**
 * Faculty field normalizers — shared between queries.ts, import-tcas.ts, and dedupe-faculties.ts.
 * Keeping one source of truth prevents display vs. slug vs. dedup mismatches.
 */

// ── Program type keywords ────────────────────────────────────────────────────
// Order matters: more specific patterns must come before shorter ones that
// would otherwise match first (e.g. "หลักสูตรนานาชาติ" before "นานาชาติ").
const PROGRAM_TYPES: [pattern: string, canonical: string][] = [
  ["หลักสูตรนานาชาติ", "หลักสูตรนานาชาติ"],
  ["นานาชาติ",         "หลักสูตรนานาชาติ"],
  ["โครงการพิเศษ",     "โครงการพิเศษ"],
  ["โครงการปกติ",      "โครงการปกติ"],
  ["ภาคปกติ",          "ภาคปกติ"],
  ["ภาคนอกเวลาราชการ", "ภาคนอกเวลาราชการ"],
  ["ภาคพิเศษ",         "ภาคพิเศษ"],
  ["ภาคภาษาอังกฤษ",    "ภาคภาษาอังกฤษ"],
]

function extractProgramType(s: string): string {
  for (const [pattern, canonical] of PROGRAM_TYPES) {
    if (s.includes(pattern)) return canonical
  }
  return ""
}

// ── normalizeProgram ─────────────────────────────────────────────────────────

/**
 * "วท.บ. สาขาวิชาเกษตรศาสตร์"                     → "เกษตรศาสตร์"
 * "ค.บ. หลักสูตรปกติ"                              → "หลักสูตรปกติ"
 * "วิทยาศาสตรบัณฑิต (เกษตรศาสตร์) เกษตรศาสตร์"    → "เกษตรศาสตร์"
 * "พ.บ."                                           → ""
 */
export function normalizeProgram(s: string | null | undefined): string {
  if (!s) return ""
  const p = s.trim()
  const afterAbbrev = p.replace(/^[฀-๿.]+\.[฀-๿]\.\s*/u, "").trim()
  if (afterAbbrev !== p) {
    return afterAbbrev
      .replace(/^สาขาวิชา\s*/, "")
      .replace(/^สาขา\s*/, "")
      .trim()
  }
  const parenMatch = p.match(/\(([^)]+)\)/)
  if (parenMatch) return parenMatch[1].trim()
  return p
}

// ── displayProgram ───────────────────────────────────────────────────────────

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** Remove `word` only where it stands alone (bounded by start/end/space/paren). */
function removeWord(s: string, word: string): string {
  if (!word) return s
  return s.replace(new RegExp(`(^|[\\s(])${escapeRe(word)}(?=$|[\\s)])`, "gu"), "$1")
}

/**
 * Human-facing program label. Unlike normalizeProgram (which is also the
 * cross-university grouping key and must stay stable for /analyze/major URLs),
 * this keeps the major that follows the parenthesised field so different
 * programs in one faculty don't render identically.
 *
 * "วิทยาศาสตรบัณฑิต (สาธารณสุขศาสตร์) สาธารณสุขศาสตร์ วิชาเอก : อนามัยสิ่งแวดล้อม"
 *   → "สาธารณสุขศาสตร์ · อนามัยสิ่งแวดล้อม"
 * "บริหารธุรกิจบัณฑิต (หลักสูตรนานาชาติ) ธุรกิจสากล" → "ธุรกิจสากล · หลักสูตรนานาชาติ"
 */
export function displayProgram(s: string | null | undefined): string {
  if (!s) return ""
  const p = s.replace(/\s+/g, " ").trim()

  const open = p.indexOf("(")
  const close = p.indexOf(")", open)
  const abbrev = p.match(/^[฀-๿.]+\.[฀-๿]\./u)?.[0]
  const isAbbrev = Boolean(abbrev)
  // "วท.บ.(ฟิสิกส์)" → "ฟิสิกส์ (วท.บ.)" — keep the degree so วท.บ./ศษ.บ. don't collide
  const parenOnly = abbrev ? p.slice(abbrev.length).trim().match(/^\(([^)]+)\)$/u) : null
  if (abbrev && parenOnly) return `${parenOnly[1].trim()} (${abbrev})`
  if (isAbbrev || open === -1 || close === -1) {
    // "บช.บ." alone → keep the abbreviation instead of an empty label
    const base = isAbbrev ? normalizeProgram(p) || abbrev! : p
    const half = base.split(" ")
    const n = half.length / 2
    // "บัญชีบัณฑิต บัญชีบัณฑิต" → "บัญชีบัณฑิต"
    return Number.isInteger(n) && half.slice(0, n).join(" ") === half.slice(n).join(" ")
      ? half.slice(0, n).join(" ")
      : base
  }

  const degree = p.slice(0, open).trim()
  const inner = p.slice(open + 1, close).trim()
  let rest = p.slice(close + 1)
  rest = rest.replace(/\(\s*(หลักสูตรนานาชาติ|นานาชาติ)\s*\)/gu, " ")
  rest = removeWord(rest, `(${inner})`)
  rest = removeWord(rest, degree)
  rest = removeWord(rest, inner)
  rest = rest
    .replace(/(?:วิชา)*วิชาเอก\s*:?\s*/gu, " ")
    .replace(/(^|\s)[:\-–]+(?=\s|$)/gu, " ")
    .replace(/\s+/g, " ")
    .trim()

  const innerType = extractProgramType(inner)
  if (!rest && innerType && innerType.length >= inner.length - 2) {
    // "หลักสูตรวิทยาศาสตรบัณฑิต สาขาวิชาX (นานาชาติ)" → "X · หลักสูตรนานาชาติ"
    const name = degree.replace(/^หลักสูตร/u, "").split(/สาขาวิชา|สาขา/u).pop()!.trim()
    if (name) return `${name} · ${innerType}`
  }
  if (!rest) return inner
  const innerIsType = PROGRAM_TYPES.some(([, canonical]) => canonical === inner)
  return innerIsType ? `${rest} · ${inner}` : `${inner} · ${rest}`
}

/**
 * Join label parts with " · ", skipping any part already contained in an
 * earlier one ("ธุรกิจสากล · หลักสูตรนานาชาติ" + "หลักสูตรนานาชาติ" → no repeat).
 */
export function joinLabel(parts: (string | null | undefined)[]): string {
  const out: string[] = []
  for (const p of parts) {
    const t = p?.trim()
    if (t && !out.some((o) => o.includes(t))) out.push(t)
  }
  return out.join(" · ")
}

// ── campusLabel ──────────────────────────────────────────────────────────────

const MAIN_CAMPUS = new Set(["", "วิทยาเขตหลัก", "หลัก"])

/**
 * Human label for the ทปอ. "วิทยาเขต" value. Main-campus values → "" (no noise);
 * values that already name the place ("ศูนย์รังสิต", "วิทยาลัยพยาบาล…") stay;
 * bare place names get "วิทยาเขต" ("สนามจันทร์" → "วิทยาเขตสนามจันทร์").
 */
export function campusLabel(campus: string | null | undefined): string {
  const c = (campus ?? "").replace(/\s+/g, " ").trim()
  if (MAIN_CAMPUS.has(c)) return ""
  return /^(วิทยาเขต|ศูนย์|วิทยาลัย|สถาบัน|โรงเรียน|campus)/iu.test(c) ? c : `วิทยาเขต${c}`
}

// ── trackKey ─────────────────────────────────────────────────────────────────

/** Admission boilerplate that carries no track meaning. "โครงการ" goes first so
 *  "การคัดเลือก…" can't eat its "การ"; the rest longest first. */
const TRACK_BOILERPLATE = [
  "โครงการ",
  "การคัดเลือกบุคคลเข้าศึกษาระดับปริญญาตรี",
  "คัดเลือกบุคคลเข้าศึกษาระดับปริญญาตรี",
  "การคัดเลือกผ่านระบบกลาง",
  "เกณฑ์การคัดเลือก",
  "เกณฑ์คัดเลือก",
  "รับผ่านระบบ",
  "รับตรงร่วมกัน",
  "รอบแอดมิชชัน",
  "รอบที่ 3",
]

/**
 * Stable key for an admission track ("รูปแบบที่ 1", "แบบใช้ A-Level", …) taken
 * from the free-text `detail` column, so the same track lines up across years.
 * Generic boilerplate ("Admission", "รอบแอดมิชชัน") → "" (the default track).
 *
 * "โครงการรอบที่ 3 Admission รูปแบบที่ 1" / "admission (แบบที่ 1)" → "รูปแบบ1"
 */
export function trackKey(detail: string | null | undefined): string {
  let s = (detail ?? "").toLowerCase().replace(/\s+/g, " ")
  s = s.replace(/admissions?\s*\d?/g, " ")
  for (const b of TRACK_BOILERPLATE) s = s.split(b).join(" ")
  s = s
    .replace(/(?:รูป)?แบบ(?:ที่)?\s*(\d+)/gu, " รูปแบบ$1 ")
    .replace(/a\s*-?\s*level/g, "alevel")
    .replace(/tgat\s*\/?\s*tpat/g, "tgattpat")
    .replace(/[()\-–/,.:]/g, " ")
  return s.replace(/\s+/g, "")
}

// ── normalizeMajor ───────────────────────────────────────────────────────────

/**
 * "วิชาเอกพืชสวน"                       → "พืชสวน"
 * "เกษตรศาสตร์ วิชาเอกพืชสวน แผนที่ 1" → "พืชสวน แผนที่ 1"
 * "หลักสูตรนานาชาติ"                    → "หลักสูตรนานาชาติ"
 */
export function normalizeMajor(s: string | null | undefined): string {
  if (!s) return ""
  const stripped = s.replace(/^(วิชาเอก|เอก)\s*/u, "").trim()
  const match = stripped.match(/^.+?\s+วิชาเอก\s*(.+)$/)
  if (match) return match[1].trim()
  return stripped
}

// ── normalizeDetail ──────────────────────────────────────────────────────────

/**
 * Strips admission-method boilerplate and extracts the meaningful program-type
 * keyword (ภาคปกติ, โครงการพิเศษ, หลักสูตรนานาชาติ, …) when the raw value is
 * a verbose concatenation that begins with the faculty name.
 *
 * "วิทยาลัยการคอมพิวเตอร์ วท.บ. ... สาขาวิชา... ภาคปกติ"  → "ภาคปกติ"
 * "คณะวิทยาศาสตร์ เทคโนโลยีสารสนเทศ (โครงการพิเศษ)"       → "โครงการพิเศษ"
 * "การรับตรงร่วมกัน (รหัส 431613124-เศรษฐศาสตร์)"          → "เศรษฐศาสตร์"
 * "โครงการพิเศษ"                                           → "โครงการพิเศษ"
 * "โครงการปกติ"                                            → "โครงการปกติ"
 * "Admission1"                                             → ""
 */
export function normalizeDetail(
  s: string | null | undefined,
  facultyName?: string
): string {
  if (!s) return ""
  let d = s.trim()

  // Format normalisation
  d = d.replace(/^Admission-\s*/u, "")
  const m = d.match(/การรับตรงร่วมกัน\s*\(รหัส\s*[\w-]+-([^)]+?)\s*\)?$/u)
  if (m) d = m[1].replace(/\)$/, "").trim()

  // Filter: admission-method boilerplate. The trailing class includes \d so
  // round labels like "Admission1" / "Admission2" are dropped too (not just
  // "Admission" / "Admission (…)") — matches the documented contract above.
  if (/^Admission(\s|\d|$|\()/iu.test(d)) return ""
  if (/^ใช้คะแนน/.test(d))             return ""
  if (/^การคัดเลือก/.test(d))          return ""
  if (/^การรับตรง/.test(d))            return ""
  if (/^รับตรง/.test(d))               return ""

  // When the detail is a verbose concatenation starting with the faculty name,
  // extract only the program-type keyword from the remainder of the string.
  // Previously this entire case returned "" which hid ภาคปกติ / โครงการพิเศษ.
  if (facultyName && d.startsWith(facultyName)) {
    return extractProgramType(d.slice(facultyName.length))
  }

  return d
}

// ── Loose dedup key ──────────────────────────────────────────────────────────
// Tighter merge rules used by `deduplicateFacultyRows`. Detection script
// (scripts/find-duplicate-faculties.ts) found 42 duplicate groups under these
// rules — 26 of them are COTMES TCAS64-vs-TCAS69 wording drift
// ("แพทยศาสตรบัณฑิต" vs "หลักสูตรแพทยศาสตรบัณฑิต มหาวิทยาลัยX").

const THAI_DEFAULT_DETAILS = new Set(["ภาษาไทย", "ปกติ", "ภาคปกติ"])
const THAI_DEFAULT_MAJORS  = new Set(["ภาษาไทย"])

function stripEmbeddedUniSuffix(s: string, uniName: string): string {
  let out = s.trim()
  if (uniName && out.endsWith(uniName)) {
    out = out.slice(0, -uniName.length).trim()
  }
  out = out
    .replace(/\s*(จุฬาลงกรณ์มหาวิทยาลัย|มหาวิทยาลัย[^\s]+|สถาบัน[^\s]+|วิทยาลัย[^\s]+)$/u, "")
    .trim()
  return out
}

/**
 * Looser than normalizeProgram: strips "หลักสูตร" prefix, "(ศศ.บ.)" degree-type
 * parens, trailing "ภาคปกติ" (default baseline), and embedded university name.
 * Keeps ภาคพิเศษ / นานาชาติ because those denote distinct programs.
 */
export function looseProgram(program: string, uniName: string): string {
  let s = program.trim()
  s = s.replace(/\s*\([฀-๿.]+\.[฀-๿]\.\)\s*/gu, " ")
  s = s.replace(/^(หลักสูตร|สาขาวิชา|สาขา|วิชา|วิชาเอก)\s*/u, "")
  s = s.replace(/\s*(ภาคปกติ|หลักสูตรปกติ|โครงการปกติ)$/u, "")
  s = stripEmbeddedUniSuffix(s, uniName)
  s = s.replace(/\s+/g, " ").trim()
  return s
}

export function looseDetail(detail: string | null | undefined, facultyName: string): string {
  const norm = normalizeDetail(detail ?? "", facultyName)
  if (!norm) return ""
  return THAI_DEFAULT_DETAILS.has(norm.trim()) ? "" : norm
}

export function looseMajor(majorName: string | null | undefined): string {
  const norm = normalizeMajor(majorName ?? "")
  if (!norm) return ""
  return THAI_DEFAULT_MAJORS.has(norm.trim()) ? "" : norm
}

export function looseFacultyKey(
  f: { name: string; program: string; majorName: string | null; detail: string | null },
  uniName: string,
): string {
  return [
    f.name.trim(),
    looseProgram(f.program, uniName),
    looseMajor(f.majorName),
    looseDetail(f.detail, f.name),
  ].join("|")
}
