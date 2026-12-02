# แผนแก้ไขจากการ Code Review (2026-11-28)

ที่มา: review รอบ 2026-11-28 (ดู `context/History_log/2026-11-28.md`)
ข้อที่มี ✓ = ยืนยันแล้วด้วยการรัน/อ่าน code

หลักการ:
- แก้ทีละ phase, 1 phase = 1 PR (หรือแยกย่อยถ้าใหญ่)
- ทุก phase ต้องผ่าน `npx tsc --noEmit`, `npm test`, `npm run build` ก่อน merge
- งานที่แตะ DB → บันทึก `context/database.md` ทุกครั้ง
- bug ที่เป็น logic → เพิ่ม test 1 ตัวที่ fail ก่อนแก้

---

## Phase D — ความถูกต้องของข้อมูล (สำคัญที่สุดของ product, ~1.5–2 วัน)

ที่มา: audit 2026-11-28 ใน `context/database.md` — min/max ตรง CSV 99.9% แต่มีปัญหาเชิงโครงสร้าง

- [x] **D1 ✓ เลิกแสดง avgScore ปลอม** (code เสร็จ 2026-11-28)
  - [x] ลบ "คะแนนเฉลี่ย" ออกจาก UI ทุกจุด + ข้อความใน terms / major page
  - [x] เกณฑ์ใหม่ (ผู้ใช้เลือก): โอกาสสูง = ≥ คะแนนต่ำสุดที่สูงที่สุดใน 3 ปีล่าสุด (ต้องมี ≥ 2 ปี) — `getHighChanceThreshold` ใน `src/utils/analyze.ts`
  - [x] รวม 3 ก้อนใน `actions.ts` เป็น `buildAdmissionResult` (= 4.1), แสดงปีที่เทียบ (= 2.1 บางส่วน)
  - [ ] Schema: `TcasScore.avgScore` → nullable แล้ว drop + ลบการคำนวณใน `import-tcas.ts:271`, `import-weights.ts:215` (ต้อง migrate prod — รอสั่ง)
  - [ ] `prisma/seed.ts` มีคะแนนแต่งขึ้น (จุฬาแพทย์ 91.2 ฯลฯ) — ลบหรือเปลี่ยนเป็น fixture ที่ระบุชัดว่าใช้ dev เท่านั้น
- [x] **D2 ✓ แยกโครงการในหลักสูตรเดียว** — ✅ apply production 2026-11-28 (`scripts/reconcile-tracks.ts --commit`); เหลือ: import-tcas ให้รู้จัก track — identity ปัจจุบัน (uni, programCode, major) ยุบ "รูปแบบที่ 1/2" รวมกัน แถวหลังทับแถวแรก
  - ใส่ `normalizeDetail(project)` เข้า identity ของมหาลัยปกติ (ระวัง: ต้องให้ชื่อโครงการเดียวกันข้ามปี map เป็น key เดียว — ทดสอบกับ มมส. `10210112220201A`)
  - เขียน dry-run ก่อน: นับ faculty ใหม่ที่จะเกิด + ตัวอย่าง 20 หลักสูตร ให้คนตรวจ
  - Re-import บน Supabase branch → ตรวจ → ค่อยทำ prod; Faculty id เปลี่ยน → ต้องทำ 3.2 (slug URL + redirect) ก่อนหรือพร้อมกัน
- [x] **D3 ✓ PNU 2564 สเกล GPAX (13 แถว)** — ✅ ลบแล้ว (apply D2) — ใน `clean()` ทิ้งแถวที่ `maxScore <= 4` (หรือ flag) แล้วลบ 13 แถวที่มีอยู่
- [x] **D4 ✓ TcasScore ต้องมีแหล่งเดียวต่อปี** — ✅ 2026-11-28: ข้อมูล 2568 กลับเป็น CSV (apply D2) + import-weights เลิกเขียน TcasScore — `import-weights.ts:216` เขียนทับคะแนน 2568 จาก API
  - ให้ import-weights เขียนแค่ `FacultyRequirement`; คะแนนมาจาก CSV ทางการเท่านั้น
  - เพิ่ม `TcasScore.source` (`"tcas_csv" | "mytcas_api"`) ถ้าจำเป็นต้องใช้ API
  - ตรวจ 21 แถว 2568 ที่ไม่ตรง CSV (14 รหัส กสพท.)
- [x] **D5 `clean()` ทิ้ง min = max** — ✅ เข้าแล้ว (apply D2) — เปลี่ยน `>=` เป็น `>` (รับคนเดียวก็เป็นข้อมูลจริง)
- [ ] **D6 ข้อมูลเก่า/ปีเดียว** — 1,018 คณะข้อมูลล่าสุด ≤2567, 986 มีปีเดียว
  - แสดงปีเสมอ (= 2.1), ข้อมูลปีเดียว → ไม่แสดง trend, ข้อมูล ≤2566 → ป้าย "ข้อมูลเก่า อาจปิดรับแล้ว"
- [ ] **D7 `field = other` 31%** — ขยาย regex `detectField` (สัตวแพทย์, เกษตร, ครุ/ศึกษาศาสตร์, นิเทศ, สาธารณสุข, ฯลฯ) แล้ว backfill
- [ ] **D8 Data check script** — `scripts/audit-data.ts` รัน query ของ audit นี้ (read-only) หลังทุก import; เพิ่ม cross-check กับ CSV

- [ ] **D9 คณะสายแพทย์ กสพท. ให้แสดงที่มหาลัยตัวเองด้วย** (audit 2026-11-28)
  - Schema: `Faculty.memberUniversityId String?` + relation + index (DB change → log)
  - Backfill: จับคู่ชื่อมหาลัยใน `Faculty.name` ของแถว กสพท. (121/125 ตรง) — script dry-run แสดงผลจับคู่ให้ตรวจก่อน
  - พระมงกุฎเกล้า 4 แถว: สร้าง University ใหม่ หรือให้อยู่ใต้ กสพท. อย่างเดียว (ต้องตัดสินใจ)
  - Query หน้ามหาลัย/รายการคณะ/sitemap: `universityId = X OR memberUniversityId = X`; UI ติดป้าย "รับผ่าน กสพท." และลิงก์ไปที่ URL เดียวกัน (ไม่สร้าง URL ซ้ำ)
  - ลบแถวซ้ำ 2564 จำนวน 36 แถว (คะแนนเท่าแถวหลัก) — ตรวจ PredictionHistory/FacultyMBTIMatch ที่ชี้แถวเหล่านี้ก่อน
  - `import-tcas.ts`: ตั้ง memberUniversityId ตอน import กสพท. + กันแถวซ้ำ
  - แก้ `detectField`: ใช้ชื่อหลักสูตรก่อนชื่อคณะ (รังสีเทคนิค ≠ medicine), เพิ่มสัตวแพทย์

- [ ] **D10 ชื่อคณะ/สาขาซ้ำ + แถวแตกจากชื่อเปลี่ยน** (audit 2026-11-28)
  - [x] **ชื่อแสดงผล** (2026-11-28): `displayProgram` + `distinctPrograms` fallback → ชื่อซ้ำในหน้าเดียว 95 → 0; `normalizeProgram` คงเดิม (เป็น key URL); majorSlug คำนวณจากแถวดิบ (= 1.2 เสร็จ, เดิมผิด 654 คณะ)
  - **Import:** trim + ยุบเว้นวรรคซ้อนทุก field (76 แถว), ตัด "คณะ" นำหน้าก่อนทำ key, รวม majorName default ("ภาษาไทย", "เอกภาษาไทย", null) เป็นค่าเดียว, ตัด "(Admission I)" ใน detail
  - **Merge แถวที่แตก:** script dry-run แสดงคู่ที่จะ merge (รหัส+แขนงเดียวกัน ปีไม่ทับกัน 10 กลุ่ม + ชื่อคณะต่างแค่ "คณะ"/เว้นวรรค 8 กลุ่ม + 42 แถวที่หน้าเว็บซ่อน) ให้คนตรวจ → ย้าย TcasScore ไปแถวหลัก → ลบแถวเก่า (ตรวจ PredictionHistory/MBTI match ก่อน)
  - หลัง merge: ลบ `deduplicateFacultyRows` ใน `queries.ts` (ไม่ควรซ่อนข้อมูลตอนแสดงผล)
  - ใส่เช็คเหล่านี้ใน `scripts/audit-data.ts` (D8) ให้รันหลังทุก import
  - หมายเหตุ: ต้นทางบางแห่งตั้งชื่อหลักสูตรกว้างเกิน (มทม. "หลักสูตรมาตรฐาน") — แสดงรหัสหลักสูตรประกอบแทน

**เสร็จเมื่อ:** ไม่มีคำว่า "คะแนนเฉลี่ย" ที่มาจากค่าคำนวณ, มมส. วิทยาการคอมพิวเตอร์แยกเป็น 2 โครงการที่ trend ต่อเนื่อง, audit script ผ่าน

---

## Phase 0 — Security (ด่วนที่สุด, ~0.5 วัน)

ทำก่อน merge branch `migrate/supabase-auth` เข้า main

- [x] **0.1 ✓ Open redirect** (แก้ 2026-11-28) — `src/features/auth/lib/validation.ts:8`
  - resolve ด้วย `new URL(raw, "http://x")` แล้วเช็ค `origin === "http://x"`; ไม่ผ่าน → `/`
  - เพิ่ม test: `/\evil.com`, `//evil.com`, `/%5Cevil.com`, `https://evil.com`, `/dashboard` (ต้องผ่าน)
- [x] **0.2 ✓ Admin guard ไม่ใช่แค่ layout** (แก้ 2026-11-28) — `src/server/admin-queries.ts`, `admin-users.ts`, `admin-charts.ts`
  - เรียก `requireAdmin()` ที่ต้นทุก query function ที่คืนข้อมูล admin (โดยเฉพาะ `getUserList` ที่มี email)
- [x] **0.3 Claim ผล MBTI ด้วย id สาธารณะ** — `src/features/mbti/actions/save-result.ts:190`
  - ตอน save สร้าง `claimToken` (random) เก็บใน DB + localStorage ของคนทำ quiz
  - `claimMBTIResultAction` ต้องรับ token ที่ตรงกัน (DB change → log)
- [x] **0.4 Validate input ของ server actions**
  - `analyzeAction`, `savePendingHistoryAction` (`src/server/actions.ts:22,157`): คะแนน 0–100, `Number.isFinite`
  - `saveQuizResult`: เช็ค `mbtiType` ∈ 16 types, จำกัดขนาด `answers`/`scores`, `durationMs` เป็นตัวเลขบวก
- [x] **0.5 Rate limit endpoint สาธารณะ**
  - `saveQuizResult`, `/api/qr/ebook` — เริ่มจาก in-memory/IP แบบง่าย หรือ Upstash ถ้ารันหลาย instance บน Vercel
  - `/api/qr/ebook`: เทียบ secret ด้วย `crypto.timingSafeEqual`
- [x] **0.6 `.env.example` ไม่ถูก track** — เพิ่ม `!.env.example` ใน `.gitignore`, ลบ `CLERK_SECRET_KEY` ออกจาก template

**เสร็จเมื่อ:** test redirect ผ่าน, เข้า `/admin` ด้วย user ปกติไม่ได้ข้อมูล, claim ด้วยแค่ id ไม่ได้

---

## Phase 1 — Bug ที่ผู้ใช้เจอ (~0.5–1 วัน)

- [x] **1.1 ✓ Compare fetch วนไม่จบ** — `src/features/compare/components/compare-client.tsx:196`
  - เปลี่ยน `requirement` เป็น `RequirementData | null | undefined` (`undefined` = ยังไม่โหลด) แล้ว effect fetch เฉพาะ `undefined`
- [x] **1.2 ✓ `normalizeProgram` ไม่ idempotent** (แก้ 2026-11-28: majorSlug จากแถวดิบ — ดู D10) — `src/lib/normalize-faculty.ts`
  - เพิ่ม test: `normalize(normalize(x)) === normalize(x)` กับชื่อที่มีวงเล็บ/ตัวย่อปริญญา
  - คำนวณ `majorSlug` จาก raw row ใน query แล้วส่งออกไป (`scores/[universitySlug]/[facultySlug]/page.tsx:59`, `result-card.tsx:141`)
- [x] **1.3 ✓ ปุ่มย้อนกลับ MBTI** — `src/features/mbti/components/mbti-quiz.tsx:233` → `setPool(p => [prevQ, ...p])`
- [x] **1.4 ✓ ตอบกลางทั้งหมดได้ ESTJ** — `src/utils/mbti.ts:213`
  - ถ้า dimension ใด net = 0 → ถามคำถามเพิ่มใน dimension นั้น หรือไม่ให้จบ quiz (ห้าม default เงียบๆ) + test
- [ ] **1.5 ✓ ไม่มี seed `MBTIProfile`** — เขียน `scripts/seed-mbti-profiles.ts` จาก `src/data/mbti-types.ts` (upsert) — ทำคู่กับ 3.3
- [x] **1.6 Race ตอนเลือกคณะเร็ว** — `src/features/analyze/components/analyze-form.tsx:370-393` เช็ค id ล่าสุดก่อน setState
- [x] **1.7 Submit ใช้เงื่อนไขไม่ตรง UI** — `analyze-form.tsx:407` ใช้ `hasWeights` เหมือน `:461`
- [x] **1.8 Reset แล้ว dropdown คณะว่าง** — `analyze-form.tsx:471` ไม่ต้อง `setFaculties([])`
- [x] **1.9 `.sort()` mutate prop** — `src/features/analyze/components/result-card.tsx:116` ใช้ `result.latestSeats` หรือ `[...arr].sort()`
- [x] **1.10 Timer MBTI เริ่มตอน mount** — `mbti-quiz.tsx:68,70` reset ตอนกด Start
- [x] **1.11 Cancel share แล้วขึ้น "คัดลอกแล้ว"** — `mbti-result-card.tsx:168` ข้ามเมื่อ `AbortError`

**เสร็จเมื่อ:** test ใหม่ผ่าน + ลองใน browser: compare คณะที่ไม่มี requirement, ย้อนกลับใน quiz, reset ฟอร์ม

---

## Phase 2 — ความถูกต้องของข้อมูล (~0.5 วัน)

ตามกฎ CLAUDE.md: แยกข้อมูลจริง vs ประมาณการ

- [x] **2.1 แสดงปีที่ใช้เทียบ** (ทำใน D1) — เพิ่ม `latestYear` ใน `AdmissionResult` (`src/types/tcas.ts:99`) แสดง "เทียบกับคะแนนต่ำสุดปี 25xx"
- [x] **2.2 ป้าย "ประมาณการ"** (ข้อความแชร์ไม่มีระดับโอกาสแล้ว; การ์ดผลมีป้ายประมาณการ) — `share-result-button.tsx:21`, `compare-table.tsx`, `major-comparison-table.tsx`
- [ ] **2.3 ตัวเลขตายตัว** — "ย้อนหลัง 6 ปี" (`analyze/page.tsx:15,38`, `analyze/major/[slug]/page.tsx:43`) และสถิติหน้าแรก (`app/page.tsx:122-140`) → นับจาก DB (cached)
- [ ] **2.4 Label chance ให้ตรงกัน** — dashboard "ยากขึ้น" → ใช้ `CHANCE_CONFIG` (ทำคู่ 4.3)

---

## Phase 3 — โครงสร้าง & Database (~1–1.5 วัน)

- [ ] **3.1 ✓ แยก helper ออกจาก analyze-form** (ตัด import วน + bundle ทุกหน้า)
  - ย้าย storage helpers (`analyze-form.tsx:75-162`) → `src/features/analyze/lib/storage.ts`
  - แก้ `src/features/auth/lib/post-auth.ts:3` ให้ import จากที่ใหม่
  - ตรวจขนาด bundle หน้าแรกก่อน/หลัง (`next build` output)
- [ ] **3.2 ✓ URL คณะไม่ใช้ cuid** — `scores/[universitySlug]/[facultySlug]`
  - เพิ่ม `Faculty.slug` (unique ต่อ university) หรือใช้ `programCode` → backfill → route ด้วย slug
  - cuid เดิม → `permanentRedirect` ไป URL ใหม่ (ไม่ให้ลิงก์เก่า 404)
  - เพิ่ม `alternates.canonical`, อัปเดต `sitemap.ts`
  - (DB change → log)
- [ ] **3.3 MBTI source of truth เดียว**
  - ใช้ `src/data/mbti-types.ts` เป็นหลัก, `MBTIProfile` เก็บแค่ที่ FK ต้องใช้ (seed จากไฟล์ — 1.5)
  - ลบ merge DB-override ใน `src/server/mbti-queries.ts:53-65`
  - ตัดสินใจ `MBTIQuestion`: ไม่ใช้ → drop table + `scripts/seed-mbti-statements.ts`
- [ ] **3.4 `MBTIResult.userId` relation** — `prisma/schema.prisma:211` เพิ่ม `@relation(... onDelete: SetNull)` แล้วลบ code ที่ null เอง (`actions.ts:63`) — เช็ค orphan rows ก่อน migrate
- [ ] **3.5 Index/constraint**
  - `PredictionHistory @@index([facultyId])`
  - `FacultyMBTIMatch` unique ที่ `facultyId` เป็น null → ใช้ partial unique index หรือทำ `facultyId` required
- [ ] **3.6 ลบ column ที่ไม่ใช้** — `University.logoUrl` (ไม่ render), `MBTIProfile.emoji`; `User.clerkId` หลังยืนยัน prod migrate ครบ

**เสร็จเมื่อ:** migration รันบน branch DB ผ่าน, ลิงก์คณะเก่า redirect ได้, หน้าแรกไม่โหลด analyze-form

---

## Phase 4 — รวม code ซ้ำ (~1 วัน)

- [x] **4.1 `buildAdmissionResult(faculty, score)`** (ทำใน D1) ใน `src/utils/analyze.ts` แทน 3 ก้อนใน `actions.ts` (31, 162, 234) + `savePrediction()` แทน 2 ก้อน
- [ ] **4.2 Trend เดียว** — ใช้ `calculateTrend` + export `TREND_CONFIG` (ลบ `quickTrend`, algorithm ใน `insights.ts:56`, trendConfig 4 ที่, เลิกใช้ `text-red-500`)
- [ ] **4.3 Chance เดียว** — `CHANCE_CONFIG` ที่เดียว (ลบใน `admin/page.tsx:16`, `chance-distribution-chart.tsx:15`, `dashboard-list.tsx:13`); รวม `entryChance`/`computeChance` → `computeEntryChance`
- [ ] **4.4 Mapper ใน `queries.ts`** — `toUniversity` (5 ที่), `toYearlyScore`, `toRequirement`; `getProfilePageData` reuse query อื่น
- [ ] **4.5 Types** — ใช้ `AdmissionChance`, เพิ่ม `Trend`; `FacultyOption` ตัวเดียวใน `types/tcas.ts`; MBTI: `MBTI_TYPES as const` ใน `types/mbti.ts` แล้ว derive type (ลบ 4 ที่ซ้ำ, รวม key `"mbti_result_id"`)
- [ ] **4.6 Layout** — `app/(site)/layout.tsx` ใส่ Header/SiteFooter ครั้งเดียว (19 หน้า)
- [ ] **4.7 SEO metadata** — root `title.template: "%s | Jknowledge"` + openGraph default, ลบ suffix ใน 18 ไฟล์; ใช้ `SITE_URL` แทน domain ตายตัว
- [ ] **4.8 Auth pages** — `<GoogleAuthPanel mode="sign-in|sign-up">` + server `page.tsx` มี metadata; เปลี่ยน `[[...sign-in]]` เป็น route ธรรมดา
- [ ] **4.9 เล็กๆ** — `Spinner` ตัวเดียว (3 ที่), `isLinkActive` (header + mobile-menu), `declare global fbq` ที่เดียว, ลบ `"use client"` ใน `not-found.tsx`

---

## Phase 5 — Cleanup (~0.5 วัน, เสี่ยงต่ำ)

- [ ] **5.1 Dependencies** — ลบ `react-pdf`, `pdf-to-img`, `pg`, `@types/pg`; ย้าย `csv-parse`, `shadcn` → devDependencies (build ให้ผ่านหลังลบ)
- [ ] **5.2 ไฟล์/โค้ดตาย** — `components/layout/auth-layout.tsx`, `ui/badge.tsx`, `ui/select.tsx`, `hooks/`, `components/shared/`, `data/mbti-questions.ts` (shim); ฟังก์ชัน `getMBTIQuestions`, `getAllMBTIProfiles`, `getMBTITypesForFaculty`, `getLatestMBTIForUser`, `formatMajorTitle`, `shuffleArray`, `dimensionStrength`, `handleNextRef`
- [ ] **5.3 Scripts** — เก็บ import/seed/migrate; ลบ one-off ~25 ไฟล์ (`debug-*`, `check-*`, `test-*`, `snap-*`, `verify-*` ฯลฯ)
- [ ] **5.4 ข้อมูลดิบ 18 MB** — ย้าย `src/data/tcas64-69`, `faculty-requirements-backup.json` → `/data` ที่ root; gitignore `exports/`
- [ ] **5.5 Docs** — อัปเดต `STRUCTURE.md` (ยังเป็น Clerk), CLAUDE.md (font จริงคือ LINE Seed ไม่ใช่ Kanit, auth = Supabase)
- [ ] **5.6 ย้ายโฟลเดอร์** (เฉพาะที่คุ้ม)
  - `utils/analyze.ts`, `lib/user-scores.ts` → `features/analyze/lib/`
  - `lib/insights.ts`, `lib/faculty-label.ts` → `features/compare/lib/`
  - `utils/mbti.ts`, `lib/mbti-claim.ts` → `features/mbti/lib/`
  - ลบ `src/utils/`

---

## Phase 6 — Lint & แตก component ใหญ่ (ทำคู่กับงาน UI)

- [ ] **6.1 Unescaped entities (9 จุด)** — แทน `"` ด้วย `&ldquo;`/`&rdquo;` หรือ `{'"'}`
- [ ] **6.2 setState in effect (11 จุด)** — ค่าที่อ่านจาก localStorage/browser → `useSyncExternalStore` หรือ lazy init; ค่าที่ derive ได้ → คำนวณตอน render
- [ ] **6.3 แตก `analyze-form.tsx` (778)** → `useAnalyzeForm()` + `<FacultyPicker>`, `<ScoreStep>`, `<StepProgress>`
- [ ] **6.4 แตก `mbti-quiz.tsx` (609)** → `useMBTIQuiz()` (เก็บแค่ `answers`, derive progress ด้วย reduce — ลบ scoring ซ้ำ 3 ที่) + `<QuizIntro>`, `<QuestionCard>`, `<LikertScale>`
- [ ] **6.5 MBTI result** — หลัง save `router.push('/result/'+id)` ใช้ server page, รวม `<MBTIProfileSections>`, ลบ client card ซ้ำ; `html-to-image` → dynamic import; fetch faculty ครั้งเดียว
- [ ] **6.6 เปิด lint ใน CI** หลัง 0 errors

---

## ลำดับ & การพึ่งพา

```
Phase 0 ──► merge migrate/supabase-auth
Phase 1 ──► Phase 2
Phase 3.1 (ไม่ขึ้นกับใคร — ทำพร้อม Phase 1 ได้)
Phase 1.5 + 3.3 ทำด้วยกัน
Phase 4 หลัง Phase 1 (แก้ไฟล์เดียวกัน)
Phase 5 ทำเมื่อไหร่ก็ได้ (5.6 หลัง Phase 4)
Phase 6 ทำทีละหน้าตอนปรับ UI
```

รวมประมาณ 5–6 วันทำงาน (ไม่รวม Phase 6)

---

## งานที่เกิดใหม่ (2026-11-28)

- [x] **W1 import-weights track-aware + TCAS70** — เขียน production แล้ว (3,508 แถว)
- [x] **W2 ตัวคำนวณรองรับเกรด** — gpax/gpa21–29 หารด้วย 4 (`src/lib/subjects.ts`); บั๊กเดิมกระทบ 2,233 คณะ
- [ ] **W3 import-tcas.ts ให้รู้จัก track** — ตอนนี้ห้ามรัน (จะรวม track กลับ); ทางเลือก: ให้ import รอบหน้าใช้ reconcile-tracks.ts แทน
- [ ] **W4 estMinScore** — แหล่ง ly-programs ตอบ 403; หาแหล่งใหม่หรือเลิกแสดงสำหรับปีใหม่
- [ ] **W5 restore script** สำหรับไฟล์ใน backups/
- [x] **C1 วิทยาเขต (campus)** — 2026-12-01: เก็บจาก CSV + แสดงผล (เขียน production แล้ว)
- [x] **C2 reconcile idempotent** — 2026-12-01: second pass = 0 ยืนยันบนข้อมูลจริง
- [ ] **C3 รหัสหลักสูตรเปลี่ยนข้ามปี** — 271 กลุ่ม (เช่น มก. …3101A → …3102A) แตกเป็นหลายแถว; ต้องมีกฎเชื่อมรหัสเก่า-ใหม่ (ข้อความเหมือนกัน + ปีไม่ทับกัน) ใน reconcile
- [ ] **C4 14 แถวปี 2568 จาก API** — อยู่ใน 34 คณะที่ไม่อยู่ใน CSV; ตัดสินใจลบหรือ label ว่าไม่ใช่ข้อมูลทางการ

---

## รีวิวรอบ 2 (2026-12-02) — dashboard / profile / admin / TCAS Folio / auth / shell

ตรวจซ้ำแล้ว: ข้อเก่าที่ยังเปิดอยู่ยังมีจริงใน code (1.1, 1.3, 1.4, 1.9, 3.1, 4.2–4.4, 5.1, 5.2)

### ความถูกต้องที่ผู้ใช้เห็น
- [x] **R1 Dashboard นับจาก 20 รายการล่าสุด** — `dashboard-queries.ts:33` `take: 20` แต่ตัวเลข "วิเคราะห์แล้ว/โอกาสสูง/ยากขึ้น" (`dashboard/page.tsx:35`) คิดจาก array นี้ → หยุดที่ 20; ใช้ `groupBy` แยก
- [x] **R2 ไม่มี timeZone ทั้งโปรเจกต์** — `dashboard-list.tsx:27` (client) แสดงชั่วโมงต่างกัน server(UTC)/browser(+7) → hydration mismatch; profile, admin users ด้วย → formatter กลาง `timeZone: "Asia/Bangkok"`
- [x] **R3 กราฟ admin แบ่งวันตาม UTC** — `admin-charts.ts:18,25` กิจกรรม 00:00–07:00 ไทยไปตกวันก่อน; ใช้ `AT TIME ZONE 'Asia/Bangkok'`
- [x] **R4 ลบบัญชีลำดับผิด** — `actions.ts` ลบแถว DB ก่อน แล้วถ้าลบ auth user ไม่ได้ คืน ok:false (ข้อมูลหายแต่บัญชียังอยู่) → ลบ auth ก่อน; `edit-name-form.tsx:37` ไม่เช็คผล ok
- [x] **R5 callback 500 ถ้า ensureUser พัง** — `auth/callback/route.ts:19` session ตั้งแล้วแต่ผู้ใช้เห็น error → try/catch แล้ว redirect

### ความปลอดภัย / PDPA
- [x] **R6 สิทธิ์ e-book เป็น cookie ค่าคงที่ `ebook_access=1`** — ตั้งเองได้; download redirect ไป Blob URL ถาวรที่แชร์ต่อได้ → cookie ลงลายเซ็น HMAC หรือเก็บสิทธิ์ที่ User, signed URL อายุสั้น
- [x] **R7 รูปตัวอย่าง TCAS Folio 22 หน้าเปิดได้โดยไม่ login** — `public/tcas-folio/pages/*.webp`; ตัดสินใจว่าให้สาธารณะได้ หรือเสิร์ฟผ่าน route ที่เช็คสิทธิ์
- [x] **R8 ถอนความยินยอมคุกกี้ไม่ได้** — `cookie-consent.tsx` ไม่มีปุ่มเปิดตั้งค่าอีก; ถอนแล้ว gtag/fbq ยังส่งจนรีโหลด → ลิงก์ "ตั้งค่าคุกกี้" ใน footer + consent update + reload

### Performance
- [x] **R9 ดาวน์โหลด PDF 101 MB เข้า memory ของ browser** — `pdf-preview-card.tsx:36-57` → ใช้ลิงก์ตรง + `Content-Disposition: attachment`
- [x] **R10 `getAuthUser()` ไม่ cache ต่อ request** — `lib/auth.ts:17`; หน้า admin เรียก Supabase 4 ครั้ง → `cache()`
- [x] **R11 นับผู้ใช้ MBTI ด้วยการดึงทุกแถว** — `admin-queries.ts:78` → `COUNT(DISTINCT)`

### Code ซ้ำ / ลดได้
- [x] **R12 upsert หา userId ซ้ำ 5 ที่** (`actions.ts`, `save-result.ts`) → `getOrCreateUserId()` ใน ensure-user.ts
- [x] **R13 ดึงชื่อ/รูปจาก user_metadata 4 แบบ** (ensure-user, dashboard, profile, profile-avatar-link) → `getUserDisplay(user)`
- [x] **R14 โค้ดตาย/ล้าสมัย** — `getProfileStats`, `getLatestMBTIForUser` ไม่มีคนเรียก; comment อ้าง Clerk/password flow; `AvatarUpload` ไม่ต้อง "use client"; `deletePredictionAction` 3 query → `deleteMany({ where: { id, userId } })`
- [x] **R6b PDF ใน private Vercel Blob** — store `tcas-folio-private` (OIDC + `TCAS_FOLIO_STORE_ID`), อัปโหลดแล้ว, ลบ fallback แล้ว (2 ธ.ค.) — เหลือ: deploy แล้วลบ `Ebook.pdf` ใน store สาธารณะ "Portfolio"
