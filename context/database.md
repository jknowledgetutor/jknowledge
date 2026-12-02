# Database Log

---

## 2026-06-10 — MBTI Phase 3: Schema Cleanup (text → statement, drop optionA/B)

### สิ่งที่ทำ
- เปลี่ยน `MBTIQuestion.text` → `statement` (รักษา type `String`, ไม่ null)
- ลบคอลัมน์ `optionA`, `optionB` (เก็บคำว่า "เห็นด้วย"/"ไม่เห็นด้วย" ที่ไม่ได้ใช้แล้ว — UI fix labels เอง)
- ขั้นตอน:
  1. Run `npx tsx scripts/drop-mbti-questions.ts` ลบ 60 rows ก่อน
  2. `npx prisma db push` — schema sync ใหม่ใน 2.05s
  3. `npx prisma generate` — regen client
  4. Re-seed 60 rows ใหม่ (version=3)
- ลบ `scripts/seed-mbti.ts` ที่เป็น v1 (text/optionA/optionB) ทิ้ง

### Schema changes
- Model `MBTIQuestion`:
  - `text` → `statement` (rename)
  - ลบ `optionA String`
  - ลบ `optionB String`

### หมายเหตุ
- ใช้ `db push` (ไม่ใช่ migrate dev) ตาม convention โปรเจค
- Backup: ก่อน drop rows ขั้นนี้ DB มี 60 rows ที่ตรงกับ `mbti-statements.ts` แล้ว
- Test: `test-dim-breakdown` 12/12 + `test-stratified-picker` 26/26 ผ่าน
- TypeScript noEmit clean

---

## 2026-06-10 — MBTI Phase 2 (A.1): Item Pool 28 → 60 + Stratified Random

### สิ่งที่ทำ
- เขียน statements เพิ่ม 32 ข้อ (ids 29-60) ใน `src/data/mbti-statements.ts`
- รัน `npx tsx scripts/seed-mbti-statements.ts` — ลบ 28 rows เก่า + insert 60 rows ใหม่
- Distribution: 15 ต่อ dim × 4 dims = **60** (8 std + 7 rev per dim, reverse ratio 47%)
- ทุก row ยังเป็น `version=2` + `active=true`

### Schema changes
- ไม่มี — ใช้ MBTIQuestion model เดิม

### หมายเหตุ
- Quiz client ตอนนี้ใช้ `pickQuestionsForSession(pool, seed)` ดึง 24 ข้อ/session แบบ stratified deterministic
- Seed = Clerk userId (signed-in) หรือ localStorage uuid (guest) → retake → ได้ชุดเดิม comparable
- Phase 3 (schema cleanup `text→statement`) ค้างไว้ก่อน

---

## 2026-05-27 — Initial Schema Setup

### สิ่งที่ทำ
- สร้าง Prisma schema เริ่มต้น (ไม่ได้ใช้ migrate dev — push ตรงไปยัง DB)
- DB: PostgreSQL บน Supabase (pooler: `aws-1-ap-southeast-1.pooler.supabase.com:5432`)
- ใช้ `PrismaPg` adapter สำหรับ connection pooling

### Schema (v1)
```
University         — id, slug, name, shortName, location, color, logoUrl
Faculty            — id, universityId, slug, name, program, majorName, detail, programCode, field
TcasScore          — id, facultyId, year, round, minScore, avgScore, maxScore, seats
FacultyRequirement — id, facultyId, weights (Json), estMinScore
User               — id, clerkId, email, name
PredictionHistory  — id, userId, facultyId, userScore, chance, gap
```

### หมายเหตุ
- ไม่ได้ใช้ `prisma migrate dev` ตั้งแต่ต้น → เกิด migration drift (DB ไม่มี migration history)
- `prisma migrate dev` ในภายหลังจะ error "Drift detected: Your database schema is not in sync with your migration history"

---

## 2026-05-27 — Import TCAS64–68 Scores

### สิ่งที่ทำ
- รัน `scripts/import-tcas.ts` นำเข้าคะแนน TCAS64–68 จาก CSV 5 ไฟล์
- รัน `scripts/import-weights.ts` นำเข้า subject weights จาก mytcas API + คะแนน TCAS69

### ผลลัพธ์
- University: ~50+ สถาบัน
- Faculty: หลายพันหลักสูตร
- TcasScore: หลายพัน records (TCAS64–69)
- FacultyRequirement: 6,553 records

### Bugs พบ
1. **Faculty ซ้ำ** — `makeFacultySlug` ใช้ `programCode` เป็น key → เปลี่ยนเป็น `programName:majorName:detail` แก้แล้ว
2. **Weights ผิด 98 records** — programCode บน Faculty เป็นของ TCAS68 แต่ mytcas API แสดง TCAS69 → code อาจถูก reuse สำหรับ program อื่น (dry-run `purge-bad-weights.ts` ยืนยัน 98 records ผิด)
3. **Migration drift** — DB setup โดยไม่มี migration baseline

---

## 2026-05-27 — Dedupe + Reslug Script

### สิ่งที่ทำ
- สร้าง `scripts/dedupe-faculties.ts`
  - Phase 1: merge Faculty ที่ซ้ำกัน → โอน TcasScore/FacultyRequirement ไป canonical row (ที่มี scores เยอะสุด)
  - Phase 2: re-slug Faculty ทั้งหมด จาก `programCode` → `programName:majorName:detail`

---

## 2026-05-28 — Schema Analysis + Reset Planning

### สิ่งที่ทำ
- วิเคราะห์ column mapping ของ CSV ทั้ง 5 ปี (TCAS64–68)
- หา root cause ของ bugs ทั้งหมด
- วางแผน reset DB + redesign schema

### Root Cause Analysis

| ปัญหา | Root Cause |
|-------|-----------|
| Faculty ซ้ำใน dropdown | dedup key ใช้ raw `f.program` แทน normalized → แก้ชั่วคราวแล้วใน queries.ts |
| Weights ผิดหลักสูตร | `programCode` เก็บบน Faculty (เก็บแค่ปีล่าสุด) → ควรเก็บบน TcasScore (per-year) |
| Migration drift | ไม่ได้ใช้ `prisma migrate dev` ตั้งแต่ต้น |
| ไม่รู้ว่า weights อ้างอิงปีไหน | `FacultyRequirement` ไม่มี `year` field |

### Design Decisions (blueprint สำหรับ reset)
1. ย้าย `programCode` จาก **Faculty → TcasScore** (code เปลี่ยนทุกปี ควรเก็บ per-year)
2. Faculty slug = identity key: `lower(uni)|lower(faculty)|lower(program)|lower(major)|lower(detail)`
3. เพิ่ม `year Int` ใน `FacultyRequirement` (รู้ว่า weights อ้างอิงจากปีไหน)
4. ใช้ `prisma migrate reset` เพื่อตั้ง migration baseline ใหม่ตั้งแต่ต้น

### Reference Files
- `src/data/tcas64-69/columns.md` — column mapping + quirks แต่ละปี
- `src/data/tcas64-69/cleaning-design.md` — cleaning strategy + schema changes ฉบับสมบูรณ์
- `scripts/purge-bad-weights.ts` — dry run พบ 98 records ผิด (ยังไม่ได้รัน จริง)

---

## Schema เป้าหมาย (หลัง Reset)

```prisma
model Faculty {
  id           String       @id @default(cuid())
  universityId String
  slug         String       // identity key: lower(uni|faculty|program|major|detail)
  name         String       // facultyName
  program      String       // programName
  majorName    String?
  detail       String?
  field        FacultyField @default(other)
  // ❌ ลบ programCode ออก — ย้ายไป TcasScore
}

model TcasScore {
  id          String  @id @default(cuid())
  facultyId   String
  year        Int
  round       Int     @default(3)
  programCode String? // ✅ เพิ่มใหม่ — รหัสหลักสูตรของปีนั้น
  minScore    Float
  avgScore    Float
  maxScore    Float?
  seats       Int?

  @@unique([facultyId, year, round])
}

model FacultyRequirement {
  id          String   @id @default(cuid())
  facultyId   String   @unique
  year        Int      // ✅ เพิ่มใหม่ — ปีที่ weights อ้างอิง (เช่น 2569)
  weights     Json
  estMinScore Float?
}
```

### Import Order หลัง Reset
```
1. prisma migrate reset
2. npx tsx scripts/import-tcas.ts    ← import คะแนน 5 ปี (schema ใหม่)
3. npx tsx scripts/import-weights.ts ← import weights + TCAS69 scores
4. ตรวจสอบด้วย check scripts
```

---

## 2026-05-28 — Full DB Reset + Reimport (Schema v2)

### สิ่งที่ทำ
1. **แก้ `prisma/schema.prisma`** (ตาม design ข้างต้น)
   - ลบ `programCode` ออกจาก Faculty
   - เพิ่ม `programCode String?` + `@@index([programCode])` ใน TcasScore
   - เพิ่ม `year Int` ใน FacultyRequirement

2. **รัน `prisma migrate reset --force`** (ด้วย `PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION="reset already"`)
   - ลบข้อมูลและ schema เก่าทั้งหมด

3. **รัน `prisma migrate dev --name init`**
   - สร้าง migration baseline `20260528034852_init`

4. **เขียนใหม่ `scripts/import-tcas.ts`**
   - `makeFacultySlug`: `lower(uni|faculty|program|major|detail).slice(0, 512)`
   - `upsertFaculty`: ไม่มี programCode แล้ว
   - `upsertScore`: เพิ่ม `programCode: row.programCode || null`
   - ผลลัพธ์: **16,404 scores, 86 universities, 8,814 faculties**

5. **แก้ `scripts/import-weights.ts`**
   - ดึง programCode ล่าสุดจาก TcasScore (ไม่ใช่ Faculty):
     ```ts
     scores: { where: { programCode: { not: null } }, orderBy: { year: "desc" }, take: 1, select: { programCode, year } }
     ```
   - FacultyRequirement upsert เพิ่ม `year: TCAS_YEAR`
   - ผลลัพธ์: **7,520 weights, 6,989 TcasScore TCAS69 records**

6. **แก้ `scripts/purge-bad-weights.ts`** (post-reset)
   - ลบ `Faculty.programCode` reference ออก (field นี้ไม่มีแล้ว)
   - ใช้ nested `select` แทน `include`
   - รัน dry-run: พบ 108 records ผิด (programCode reuse ข้ามปี)
   - รัน จริง: ลบ 108 records → เหลือ **7,412 clean FacultyRequirement records**

### DB State (Final) — หลัง reset + reimport + purge
| Table | Records |
|-------|---------|
| University | 86 |
| Faculty | 8,814 |
| TcasScore | 16,404 (TCAS64–68) + 6,989 (TCAS69) = 23,393 total |
| FacultyRequirement | 7,412 (weights TCAS69, clean) |

### Migration
- Migration baseline: `20260528034852_init`
- ใช้ `prisma migrate dev` เป็น standard workflow แล้ว

### Errors ที่แก้ระหว่างทาง
| Error | สาเหตุ | แก้ |
|-------|--------|-----|
| `PrismaClientValidationError` ใน import-weights.ts | ใช้ `select` + `include` พร้อมกัน | เปลี่ยนเป็น nested `select` อย่างเดียว |
| purge-bad-weights.ts crash | reference `Faculty.programCode` ที่ลบออกไปแล้ว | ลบ reference + logic ที่เกี่ยวข้องออก |
| Prisma generated client ยังมี `programCode` บน Faculty | `prisma generate` ไม่ได้รันหลัง schema reset | รัน `npx prisma generate` → client ถูก regenerate |

---

## 2026-05-28 — Fix mytcas Language Weight Encoding Issue

### สิ่งที่ทำ
ค้นพบว่า **mytcas API มีปัญหา data quality เอง** (ไม่ใช่ programCode mismatch):

mytcas encode "ภาษาต่างประเทศ X%" แบบผิดรูปแบบ:
- **ถูก**: `{"cal_type":"1","cal_score_sum":30,"cal_subject_name":"a_lv_81 a_lv_82..."}`
- **ผิด**: `{"a_lv_81":15,"a_lv_82":15}` → แสดงผลเป็น "ฝรั่งเศส 15% + เยอรมัน 15%"

ตัวอย่าง: KKU วิศวกรรมเครื่องกล `10030104300701A` → mytcas API ส่งคืน `{"tpat3":20,"a_lv_61":30,"a_lv_64":30,"a_lv_82":20}` ซึ่งถูกเข้ารหัสผิด

### ปัญหาที่พบ
- **620 records** ใน STEM fields มี specific language subjects (a_lv_81–86) เป็น top-level fixed weights
- **48 มหาวิทยาลัย** ได้รับผลกระทบ
- หนักสุด: ม.ศิลปากร (105), กลุ่มสถาบันแพทย์ (99), มข. (53), มจพ. (47)

### แนวทางแก้
แทนที่จะลบ (purge) → **แปลง (convert)** specific lang codes ให้เป็น `a_lv_80` (A-Level ภาษาต่างประเทศ):
- `{"a_lv_81":15,"a_lv_82":15}` → `{"a_lv_80":30}` — รักษา weight info ไว้

### Script ที่สร้าง
- `scripts/fix-lang-weights.ts` — detect + convert
- `scripts/count-bad-by-uni.ts` — วิเคราะห์ปัญหาแยกตามมหาวิทยาลัย
- `scripts/check-mech-eng.ts` / `check-api.ts` — debug scripts

### ผลลัพธ์
- แปลง **821 records** → `a_lv_80` สำเร็จ
- `purge-bad-weights.ts --dry-run` ยืนยัน: **0 bad records** เหลืออยู่
- FacultyRequirement ทั้ง 7,412 records clean แล้ว

### Logic ที่ใช้ใน fix-lang-weights.ts
- STEM fields (engineering/science/medicine/nursing/pharmacy/dentistry/architecture/ict): ถ้ามี a_lv_81-86 เป็น top-level key → แปลง (ยกเว้น international programs)
- Non-STEM fields: แปลงเฉพาะถ้า specific lang ≥ 60% รวมกัน

---

## 2026-05-28 — Critical Fix: SUBJECT_LABELS mapping ผิดทั้งหมด + Re-import weights

### ปัญหาที่ค้นพบ
**SUBJECT_LABELS ใน `src/lib/subjects.ts` ใช้ NIETS official codes ซึ่งต่างจาก mytcas internal codes อย่างสิ้นเชิง**

mapping เก่า (ผิด):
- a_lv_61 = ภาษาไทย, a_lv_62 = สังคมศาสตร์, a_lv_63 = ภาษาอังกฤษ
- a_lv_82 = ภาษาเยอรมัน, a_lv_81 = ภาษาฝรั่งเศส

mapping ที่ถูกต้อง (verified จาก mytcas.com JS bundle `main.198bc51d.chunk.js`):
- a_lv_61 = คณิตศาสตร์ประยุกต์ 1, a_lv_62 = คณิตศาสตร์ประยุกต์ 2
- a_lv_64 = ฟิสิกส์, a_lv_65 = เคมี, a_lv_66 = ชีววิทยา
- a_lv_81 = ภาษาไทย, a_lv_82 = ภาษาอังกฤษ
- a_lv_83 = ฝรั่งเศส, a_lv_84 = เยอรมัน, a_lv_85 = ญี่ปุ่น
- a_lv_86 = เกาหลี, a_lv_87 = จีน, a_lv_88 = บาลี, a_lv_89 = สเปน

### ผลกระทบของ mapping ผิด
- `fix-lang-weights.ts` รอบก่อนหน้า (2026-05-27) แปลง **821 records** โดยเข้าใจผิดว่า a_lv_81 = ฝรั่งเศส, a_lv_82 = เยอรมัน → ทำให้ภาษาไทย + ภาษาอังกฤษถูกรวมเป็น `a_lv_80` (key ที่ไม่มีจริง) → ข้อมูลเสียหาย

### สิ่งที่ทำ
- แก้ `src/lib/subjects.ts` — rewrite `SUBJECT_LABELS` + `getSubjectShortCode()` ให้ใช้ mytcas codes ที่ถูกต้อง
- แก้ `scripts/import-weights.ts` — sync SUBJECT_LABELS ให้ตรงกัน
- แก้ `scripts/purge-bad-weights.ts` — `LANG_SUBJECTS` เปลี่ยนเป็น {a_lv_83..89} (เอา a_lv_81/82 ออก)
- แก้ `scripts/fix-lang-weights.ts` — `SPECIFIC_LANG` เปลี่ยนเป็น {a_lv_83..89}, target จาก `a_lv_80` → `a_lv_82`
- **Re-run `import-weights.ts`** — upsert ทับ 7,520 records ด้วยข้อมูล original จาก mytcas API (restore 821 records ที่เสียหาย)

### ผลลัพธ์หลัง re-import
```
พบข้อมูลใน mytcas : 3,415 codes
ไม่พบ             : 920 codes
weights บันทึก    : 7,520 records
TcasScore 2569    : 6,989 records
errors            : 0
```

### Data quality verification
- `purge-bad-weights.ts --dry-run` → **0 bad records** ใน 7,520 records ✅
- `fix-lang-weights.ts --dry-run` → พบ 19 records (คณะภาษาต่างประเทศจริงๆ เช่น ภาษาฝรั่งเศส/เยอรมัน/จีน) → **ไม่ต้องแก้** เพราะถูกต้องอยู่แล้ว

### หมายเหตุ
- ลบไฟล์ debug `scripts/mytcas_main.js` แล้ว
- ตอนนี้ weights แสดงผลถูกต้อง เช่น KKU วิศวกรรมเครื่องกล = TPAT3 20% + คณิตศาสตร์ประยุกต์ 1 30% + ฟิสิกส์ 30% + ภาษาอังกฤษ 20%

---

## 2026-05-28 — Switch weights source: ly-programs (2568) → rounds (2569)

### ปัญหาที่ค้นพบ
API endpoint `ly-programs/[code].json` = "last year programs" = **weights ปี 2568** ไม่ใช่ 2569

ค้นพบ endpoint ใหม่: `rounds/[code].json` → ข้อมูล rounds ทั้งหมดของปี 2569 พร้อม official weights

ตัวอย่าง KKU Computer Engineering (10030104300501A):
- 2568 (ly-programs): `{"tpat3":20,"a_lv_61":30,"a_lv_64":25,"a_lv_82":25}`
- 2569 (rounds):      `{"tpat3":20,"a_lv_61":30,"a_lv_64":20,"a_lv_82":30}` ← ต่างกัน!

### สิ่งที่ทำ
- อัพเดท `scripts/import-weights.ts`:
  - weights: ดึงจาก `rounds/[code].json` filter type="3_2569" เป็นหลัก
  - fallback: ถ้า rounds ไม่มีข้อมูล → ใช้ ly-programs (2568)
  - min/max scores: ยังใช้ ly-programs (2568 historical actual scores)
- Re-run import

### ผลลัพธ์
```
weights ปี 2569 (rounds)   : 7,210 records
weights ปี 2568 (fallback) :   399 records
TcasScore ปี 2568          : 6,989 records
errors                     : 0
```

### หมายเหตุ
- HTTP 403 บน ly-programs = โปรแกรมใหม่ที่ไม่มีข้อมูลปี 68 → ไม่กระทบ weights ปี 69
- rounds endpoint ใช้ query param `?ts=19e6d54d971` (CDN cache-busting, S3 ignores it)

---

## 2026-05-28 — Migrate University Slugs: Thai → English SEO-friendly

### สิ่งที่ทำ
- สร้าง `scripts/migrate-uni-slugs.ts` — hardcoded mapping ชื่อไทย → English slug
- รัน migration: อัพเดท `University.slug` ทั้ง 86 records
- ไม่ต้องแก้ Faculty.slug (ใช้เป็น identity key ภายใน, URL routing ใช้ Faculty.id แทน)

### ตัวอย่าง slugs ใหม่
- จุฬาลงกรณ์มหาวิทยาลัย → chulalongkorn-university
- มหาวิทยาลัยขอนแก่น     → khon-kaen-university
- มหาวิทยาลัยมหิดล        → mahidol-university
- KMUTT                    → kmutt
- KMITL                    → kmitl
- ราชมงคล (9 แห่ง)         → rmut-[campus]

### หมายเหตุ
- ราชภัฎพระนคร (ฎ) ≠ ราชภัฏพระนคร (ฏ) — DB มี 2 records (ตัวสะกดต่างกัน) → ใช้ slug -b สำหรับ variant
- อิสเทิร์น vs อีสเทิร์นเอเชีย — DB มี 2 records → slug -iat สำหรับ variant
- slugs ต้อง stable ห้ามเปลี่ยนอีก (SEO)

---

## 2026-05-28 — MBTI Schema + Seed

### สิ่งที่ทำ
- เพิ่ม 4 models ใน Prisma schema: `MBTIQuestion`, `MBTIProfile`, `FacultyMBTIMatch`, `MBTIResult`
- เพิ่ม enum `MBTIDimension` (EI, SN, TF, JP)
- รัน `prisma db push` → sync สำเร็จ
- รัน `prisma generate` → regenerate Prisma Client
- รัน `scripts/seed-mbti.ts` → seed สำเร็จ

### Schema changes
- Model `MBTIQuestion`: order, dimension (enum), text, optionA, optionB, version, active
- Model `MBTIProfile`: type (unique), nickname, emoji, tagline, description (Text), strengths (Json), careers (Json), color
- Model `FacultyMBTIMatch`: mbtiType, field, score (Float), reason, rank — unique(mbtiType, rank)
- Model `MBTIResult`: userId (nullable), mbtiType, scores (Json)
- Enum `MBTIDimension`: EI | SN | TF | JP

### Seed results
- 20 MBTIQuestion (5 per dimension)
- 16 MBTIProfile (ครบ 16 type)
- 64 FacultyMBTIMatch (4 per type)

---

## 2026-05-31 — Phase 3: เพิ่ม programCode บน Faculty + ปรับ Import Identity Logic

### สิ่งที่ทำ
- เพิ่ม `programCode String?` และ `@@index([programCode])` ใน Faculty model
- รัน `prisma db push` → sync Supabase สำเร็จ (ไม่มี data loss เพราะ nullable)
- ปรับ `scripts/import-tcas.ts` ให้ใช้ programCode เป็น identity key (แทน slug) สำหรับ Faculty lookup
- เพิ่ม in-memory Faculty cache (`preloadFacultyIndex()`) เพื่อกัน per-row DB query → ป้องกัน connection timeout

### Schema changes
- `Faculty`: เพิ่ม `programCode String?`
- `Faculty`: เพิ่ม `@@index([programCode])`
- ไม่มี migration file (ใช้ `prisma db push`)

### หมายเหตุ
- slug ยังคงอยู่เป็น display/fallback key (legacy compatibility)
- programCode คือ "รหัสหลักสูตร" จาก ทปอ. — stable ทุกปีสำหรับ regular universities

---

## 2026-05-31 — Phase 4: Full DB Clean-slate Re-import

### สิ่งที่ทำ
1. Backup FacultyRequirement 6,612 records → `src/data/faculty-requirements-backup.json`
2. Truncate ด้วย cascading delete: TcasScore → FacultyRequirement → PredictionHistory → Faculty (ใช้ `deleteMany`)
3. Re-import ทั้ง 5 ปี (TCAS64–68) ด้วย import script ที่ใช้ programCode-based identity
4. รัน `dedupe-faculties.ts` → ยืนยัน 0 duplicates
5. Restore FacultyRequirement:
   - Match ด้วย programCode (priority)
   - Fallback: (facultyName, normProgram, normMajor)
   - ผล: 5,338 restored, 1,274 not found (faculty ถูก merge แล้ว)

### DB State หลัง Phase 4
| Table | Records |
|-------|---------|
| Faculty | 4,564 |
| TcasScore | 14,099 |
| FacultyRequirement | 5,338 |

### หมายเหตุ
- FacultyRequirement 1,274 records ที่ restore ไม่ได้ = Faculty เดิมถูก merge เข้า canonical row แล้ว
- ต้องรัน `import-weights.ts` ใหม่เพื่อสร้าง FacultyRequirement ให้ครบ

---

## 2026-05-31 — Phase 5: COTMES Fix + Final Re-import

### ปัญหาที่ค้นพบ
COTMES reassign programCode ให้มหาวิทยาลัยสมาชิกต่างกันทุกปี:
- TCAS65: `50310123` = ทันตแพทย์ มหิดล
- TCAS66: `50310123` = ทันตแพทย์ จุฬา
→ programCode-based lookup จะผสม Faculty ข้ามมหาวิทยาลัยโดยผิดพลาด

### สิ่งที่ทำ
- Truncate DB อีกรอบ (4,681 Faculty, 14,072 TcasScore deleted)
- แก้ `import-tcas.ts`:
  - `isCOTMES()`: detect ด้วย `universityName.includes("กลุ่มสถาบัน")`
  - COTMES branch: ใช้ `facultyName`-based cache key แทน programCode (faculty name มีชื่อมหาวิทยาลัยอยู่ใน string)
  - Regular uni branch: ใช้ programCode-based key ตามเดิม
- Re-import ทั้ง 5 ปีด้วย logic ใหม่

### DB State Final (Phase 5)
| Table | Records |
|-------|---------|
| Faculty | **4,683** |
| TcasScore | **14,099** |
| FacultyRequirement | **5,338** |
| Duplicate Faculty groups | **0** |
| Faculty ที่มี programCode | **100%** |

### Verification
- ทันตแพทย์ จุฬา (COTMES): 1 row, years=[2564,2565,2566,2567,2568] ✅
- วิศวกรรมคอมพิวเตอร์ จุฬา (regular): 1 row, years=[2564,2565,2566,2567,2568] ✅
- Duplicate groups (programCode-based): 0 ✅

### หมายเหตุ
- COTMES identity = `(universityId, facultyName, normMajor)` — ไม่ใช้ programCode
- Regular uni identity = `(universityId, programCode, normMajor)` — stable ทุกปี
- ลด Faculty rows จาก 7,688 → 4,683 (-39%)

---

## 2026-05-29 — MBTIResult: เพิ่ม analytics fields

### สิ่งที่ทำ
- เพิ่ม 3 optional fields ใน `MBTIResult` เพื่อเก็บข้อมูลเชิง analytics
- `prisma db push` ผ่าน (Supabase)

### Schema changes
- `MBTIResult`: เพิ่ม `answers Json?` — snapshot ของ MBTIAnswer[] ทั้งหมด
- `MBTIResult`: เพิ่ม `answeredCount Int?` — จำนวนข้อที่ตอบจริง
- `MBTIResult`: เพิ่ม `durationMs Int?` — เวลาทำ quiz ทั้งหมดหน่วย ms

### หมายเหตุ
- ทุก field เป็น optional เพื่อ backward compat กับ records เก่า
- `userId` ยังคงเป็น null (anonymous) จนกว่า Clerk auth จะ integrate
- ออกแบบให้ claim-after-sign-in: client เก็บ resultId ใน localStorage แล้วส่ง userId ภายหลัง


## 2026-06-06 — Performance indexes (pending apply)

### สิ่งที่ทำ
- เพิ่ม `@@index([year, minScore])` ที่ `TcasScore` — เร่ง getLatestTcasYear + getMinScoresLatest
- เพิ่ม `@@index([userId, createdAt])` ที่ `PredictionHistory` — เร่ง dashboard + profile stats

### Migration ที่สร้างไว้ (ยังไม่ apply)
- `prisma/migrations/20260606_perf_indexes/migration.sql` — `CREATE INDEX IF NOT EXISTS` ทั้ง 2 ตัว
- รัน: `npx prisma migrate deploy` หรือ apply SQL ตรงๆ บน DB
- ไม่ destructive — สามารถรันบน production live ได้ (Postgres CREATE INDEX มี ACCESS SHARE lock เฉพาะ READ)

### หมายเหตุ
- `npx prisma generate` รันแล้ว — Prisma client recognize indexes ใหม่


---

## 2026-06-09 — MBTI Redesign: Link FacultyMBTIMatch to real Faculty rows

### สิ่งที่ทำ
- Audit: พบ FacultyMBTIMatch มี 64 rows แต่ `field` เป็น string label (ไม่ link Faculty จริง)
- เพิ่ม `facultyId` column (nullable) + relation ไป Faculty
- เปลี่ยน unique constraint: `[mbtiType, rank]` → `[mbtiType, facultyId]`
- Index เพิ่ม: `[mbtiType, rank]` composite + `[facultyId]`
- รัน `prisma db push --accept-data-loss` (DB เคยใช้ push ไม่ใช่ migrate dev — มี drift)
- Seed: 320 rows ใหม่ (20 per type × 16 types) ผ่าน `scripts/seed-mbti-matches.ts`
- เก็บ 64 rows เก่า (facultyId=null) ไว้เป็น fallback

### Schema changes
- `FacultyMBTIMatch`: เพิ่ม `facultyId String?`, relation `faculty Faculty?`
- `FacultyMBTIMatch`: เปลี่ยน `@@unique([mbtiType, rank])` → `@@unique([mbtiType, facultyId])`
- `FacultyMBTIMatch`: เพิ่ม `@@index([mbtiType, rank])`, `@@index([facultyId])`
- `Faculty`: เพิ่ม inverse relation `mbtiMatches FacultyMBTIMatch[]`

### Matching algorithm
- Rule-based: FacultyField → dimension affinity vector + keyword rules (14 patterns)
- Score = (dot(typeAffinity, facultyAffinity) + 4) / 8 → [0, 1]
- Top 20 per type คัดจาก score desc → minScore desc

### Verify
- INTJ → CompSci/Engineering (KMUTT, KU, CMU)
- ENFP → ศิลปกรรม + ภาษาเพื่อการสื่อสาร (BUU, UBU)
- ISFJ → พยาบาล/สาธารณสุข
- ESTP → บริหารธุรกิจ/การจัดการ

### หมายเหตุ
- ไม่กระทบ 64 row เดิม (facultyId=null ยังอยู่)
- Re-seed ได้ทุกเมื่อ: `npx tsx scripts/seed-mbti-matches.ts --top N`
- ถ้าจะ wipe: `--wipe` flag จะลบเฉพาะ row ที่มี facultyId (ไม่กระทบ fallback)

---

## 2026-07-14 — Supabase Auth migration: เพิ่ม supabaseId บน User

### สิ่งที่ทำ
- เพิ่มคอลัมน์ `supabaseId String? @unique` บน model `User` (join key ใหม่แทน `clerkId`)
- คง `clerkId` ไว้ระหว่าง migration — จะ drop หลัง verification ผ่าน production (ห้าม rename ตรง เพราะ `db push` จะ drop+add ทำข้อมูลหาย)
- Run `prisma db push --accept-data-loss` ผ่าน MIGRATE_URL (session pooler :5432) — warning เป็นแค่ unique constraint บนคอลัมน์ใหม่ที่ NULL ทั้งหมด ปลอดภัย

### Schema changes
- Model User: เพิ่ม `supabaseId String? @unique`

### หมายเหตุ
- Backfill `supabaseId` จะทำผ่าน `scripts/migrate-clerk-users.ts` (match ด้วย email; row ที่ email null ใช้ clerkId fallback)
- DB change #2 (drop `clerkId`) รอหลัง cutover สำเร็จ — ดู plan.md Phase 11

---

## 2026-07-15 — Supabase Auth migration: import ผู้ใช้เดิมจาก Clerk

### สิ่งที่ทำ
- รัน `scripts/migrate-clerk-users.ts` (ก่อนหน้านี้ dry-run แล้วรันจริง) — ดึงผู้ใช้ทั้งหมดจาก Clerk Backend API แล้วสร้าง Supabase Auth user คู่กัน (`email_confirm: true`, ไม่มีรหัสผ่าน — auth เป็น Google-only)
- Relink แถว `User` เดิมด้วย email → เซ็ต `supabaseId`

### ผลลัพธ์
- Clerk users ทั้งหมด: 100
- สร้างใหม่: 98
- มีอยู่แล้ว (เคย login ด้วย Google ไปก่อนตอนทดสอบ): 2
- Skipped (ไม่มี email): 0
- Prisma relinked: 87
- Prisma orphaned (คงเหลือ clerkId แต่ไม่มี supabaseId): **0** ✅

### หมายเหตุ
- ผู้ใช้ทุกคนต้อง login ผ่าน Google ด้วยอีเมลเดียวกับที่เคยใช้ใน Clerk เท่านั้น (ไม่มี password auth แล้ว — ตัดสินใจเปลี่ยนเป็น Google-only เมื่อ 2026-07-14)
- ขั้นต่อไป (ยังไม่ทำ): Phase 11 cleanup — ถอด `@clerk/nextjs`, `@clerk/ui`, `svix` ออกจาก package.json, ลบ env vars, drop `clerkId` column — รอ verify เสถียรบน production ก่อน

---

## 2026-11-28 — Data quality audit (read-only)

### สิ่งที่ทำ
- รัน SQL ตรวจสอบบน production DB ใน transaction `READ ONLY` (ไม่มีการเขียน)
- Cross-check TcasScore ทุกแถว (18,039) กับ CSV ต้นทางใน `src/data/tcas64-69/`
- State: University 88 · Faculty 5,082 · TcasScore 18,039 (2564–2569, round 3) · FacultyRequirement 4,295

### ผ่าน
- min/max ตรงกับ CSV ต้นทาง 18,018 / 18,039 แถว (99.9%)
- ไม่มี min > max, avg นอกช่วง, faculty ไม่มีคะแนน, faculty ซ้ำ, university ซ้ำ
- weights (ส่วนตัวเลข) รวม = 100 ครบทุก 4,295 แถว; parser BestOf รองรับทั้ง `|` และ space

### Data quality issues ที่พบ
1. **avgScore ไม่ใช่ข้อมูลจริง** — `import-tcas.ts:271` และ `import-weights.ts:215` คำนวณ `(min+max)/2`; CSV ไม่มีคะแนนเฉลี่ย แต่ UI แสดงเป็น "คะแนนเฉลี่ย" (score-table, score-history-chart, score-trend-chart, score-position-bar, faculty page) และ `calculateAdmissionChance` ใช้เป็นเกณฑ์ "โอกาสสูง"
2. **หลายโครงการในหลักสูตรเดียวถูกยุบเป็นแถวเดียว** — identity ของมหาลัยปกติ = (universityId, programCode, normMajor) ไม่รวม detail/โครงการ → CSV มี ~400–480 key/ปี ที่มี >1 โครงการ (เช่น "รูปแบบที่ 1/2"), แถวที่ import ทีหลังทับแถวก่อน; trend จึงสลับโครงการข้ามปี
   - ตัวอย่าง: มมส. วท.บ.วิทยาการคอมพิวเตอร์ `10210112220201A` — 2566 เก็บรูปแบบที่ 2 (95.18, 8 ที่นั่ง), 2567 เก็บรูปแบบที่ 1 (48.75) → กราฟ 40 → 12 → 95 → 49
   - minScore กระโดด >25 คะแนนระหว่างปี: 1,238 ครั้ง ใน 932 faculties (ส่วนหนึ่งจากปัญหานี้)
3. **มนร. (PNU) 2564: 13 แถวเป็นสเกล GPAX** (max ≤ 4.0 เช่น 2.01–3.57) เก็บปนกับคะแนน 0–100
4. **TcasScore 2568 มี 2 แหล่งเขียน** — CSV (`import-tcas.ts`) และ mytcas ly-programs API (`import-weights.ts:216`) → 21 แถวไม่ตรง CSV (14 รหัส กสพท. ไม่มีใน CSV), 123 แถว min = max (มาจาก API; CSV import ทิ้ง min >= max)
5. `clean()` ทิ้งแถว `min >= max` — ตัดหลักสูตรที่รับคนเดียว/คะแนนเท่ากันทิ้ง ขณะที่ 2568 จาก API เก็บไว้ → ไม่สม่ำเสมอ
6. Faculty ที่ข้อมูลล่าสุดเก่า: ≤2567 = 1,018 แห่ง (2564 อย่างเดียว 180); มีข้อมูลปีเดียว 986 แห่ง → trend/chance ไม่น่าเชื่อถือ และ UI ไม่บอกปี
7. `field = other` 1,553 / 5,082 (31%) — regex `detectField` ครอบคลุมไม่พอ
8. 438 กลุ่ม (programCode+year) ที่หลายแขนงมีคะแนนเหมือนกันทุกตัว — น่าจะเป็นคะแนนระดับหลักสูตรจากต้นทาง ไม่ใช่ bug แต่ควร label
9. estMinScore ≤ 0: 320 แถว, null: 544 — UI กรอง `> 0` แล้ว (ok)

### Schema changes
- ไม่มี

### หมายเหตุ
- ยังไม่ได้แก้ข้อมูล — แผนอยู่ใน `context/fix-plan.md` Phase D
- ข้อ 1–2 กระทบทุกหน้าที่แสดงคะแนน → ควรแก้ก่อนงาน UI

---

## 2026-11-28 — Audit: คณะสายแพทย์ใน กสพท. (COTMES) (read-only)

### สิ่งที่ทำ
- Query READ ONLY ตรวจ University `thai-medical-schools-consortium` และคณะของมหาลัยสมาชิก (ตัวอย่าง: ขอนแก่น)
- เทียบกับ CSV TCAS69

### ผลตรวจ
- กสพท. มี Faculty 125 แถว / TcasScore 397 แถว — ชื่อมหาลัยจริงอยู่ใน `Faculty.name` เช่น "คณะแพทยศาสตร์ มหาวิทยาลัยขอนแก่น"
- **คณะแพทย์/ทันตะ/สัตวแพทย์ ไม่อยู่ในหน้ามหาลัยตัวเอง** — CSV ลงไว้ใต้ "กลุ่มสถาบันแพทยศาสตร์แห่งประเทศไทย" อย่างเดียว (TCAS69: 56 แถว) → หน้า มข. ไม่มี "แพทยศาสตรบัณฑิต" เลย
- จับคู่กับ University ในระบบได้ด้วยชื่อ: 121/125; ไม่เจอ 4 แถว = วิทยาลัยแพทยศาสตร์พระมงกุฎเกล้า (ชาย/หญิง) ซึ่งไม่มีใน University table
- **แถวซ้ำ 36 แถว**: แต่ละคณะมีแถวที่ 2 (`majorName` = null, program ชื่อสั้น เช่น "แพทยศาสตรบัณฑิต") มีแค่ปี 2564 และคะแนนเหมือนแถวหลักทุกตัว → ข้อมูล 2564 ซ้ำ 2 ที่, แถวเหล่านี้โผล่เป็นคณะแยกที่มีข้อมูลปีเดียว
- กสพท. มีแถวที่มีข้อมูลปีเดียว 58 แถว (36 = แถวซ้ำข้างบน, ที่เหลือเช่นเภสัช มข. เข้ากสพท. ปี 2567–68)
- ชื่อหลักสูตรสะกดผิดจากต้นทาง: "แพทยศาสตรบัณพิต" (2), "ทันตแพยศาสตรบัณฑิต" (1)
- `detectField` ผิด: มข. "คณะแพทยศาสตร์ — รังสีเทคนิค / เวชนิทัศน์" ได้ field = medicine (จับจากชื่อคณะ), สัตวแพทย์ = other
- programCode ของ กสพท. เปลี่ยนทุกปี (2564 = 1031…, 2565+ = 5031…) → ยืนยันว่า identity ต้องใช้ชื่อคณะ (ตาม Phase 5 เดิม)

### Schema changes
- ไม่มี

### หมายเหตุ
- ข้อเสนอ: เพิ่ม `Faculty.memberUniversityId` (nullable FK → University) สำหรับแถว กสพท. แล้วให้หน้ามหาลัยแสดง `universityId = X OR memberUniversityId = X` — ข้อมูลอยู่ที่เดียว ไม่ duplicate คะแนน
- แผนอยู่ใน `context/fix-plan.md` D9

---

## 2026-11-28 — Audit: ชื่อคณะ/สาขาซ้ำ และการแตกแถวจากชื่อที่เปลี่ยน (read-only)

### สิ่งที่ทำ
- รัน analysis (tsx + `src/lib/normalize-faculty.ts` ตัวจริง) กับ Faculty ทั้งหมด 5,082 แถว แบบ READ ONLY
- ยืนยันบนหน้าเว็บจริง (`/scores/khon-kaen-university`) และเทียบ CSV ต้นทาง

### ผลตรวจ
1. **ชื่อที่แสดงซ้ำกันทุกตัวอักษรในหน้าเดียว: 95 กลุ่ม** — `normalizeProgram` เอาเฉพาะข้อความในวงเล็บแล้วทิ้งส่วนท้ายที่เป็นชื่อสาขา
   - เช่น มข. "วิทยาศาสตรบัณฑิต (สาธารณสุขศาสตร์) … วิชาเอก : อนามัยสิ่งแวดล้อม" / "… อาชีวอนามัย…" → แสดงเป็น "คณะสาธารณสุขศาสตร์ · สาธารณสุขศาสตร์" ซ้ำ 5+ รายการ คะแนนต่างกัน (รหัส 10030111112704A/05A/06B แยกชัดในต้นทาง)
2. **หน้ารายการซ่อนแถวซ้ำแทนการ merge: 42 แถว** (`deduplicateFacultyRows` เก็บแถวที่มีปีมากกว่า) → ปีข้อมูลหายจากหน้าเว็บ 17 ปี
3. **รหัสหลักสูตร+แขนงเดียวกันแต่แตกหลายแถว: 20 กลุ่ม** (ปีไม่ทับกัน 10 = แตกเพราะข้อความเปลี่ยนข้ามปี) — สาเหตุ: majorName "ภาษาไทย"/"เอกภาษาไทย"/null, เว้นวรรค "วท.บ.สาขา" vs "วท.บ. สาขา", detail "(Admission I)" vs "(Admission)"
4. **ชื่อคณะเปลี่ยนข้ามปี: 8 กลุ่ม** — ตัด/เติม "คณะ", เว้นวรรคซ้อน
   - ยืนยัน CSV: มทม. `40610130300501A` = "คณะวิศวกรรมศาสตร์" (TCAS66) → "วิศวกรรมศาสตร์" (TCAS67)
5. ข้อความมีเว้นวรรคเกิน/หัวท้าย 76 แถว (เป็นต้นเหตุของข้อ 3–4 บางส่วน)
6. ชื่อหลักสูตรต่างกันแค่ตัวย่อปริญญา 19 กลุ่ม — **ตรวจแล้วส่วนใหญ่เป็นคนละหลักสูตรจริง** (วท.บ. vs ศษ.บ. ฟิสิกส์, ค.บ. vs ศศ.บ.) ไม่ต้อง merge
7. ต้นทางบางแห่งใช้ชื่อหลักสูตรกว้างเกินจนแยกไม่ได้ (มทม. "หลักสูตรมาตรฐาน" หลายสาขาวิศวะ) — แก้จาก CSV ไม่ได้

### Schema changes
- ไม่มี

### หมายเหตุ
- แผนแก้: `context/fix-plan.md` D10 — ทำร่วมกับ D2 (identity ใหม่ + re-import) จะคุ้มที่สุด

---

## 2026-11-28 — D2 + D10: dry-run reconcile แยกโครงการ/รวมแถวที่แตก (read-only, ยังไม่เขียน)

### สิ่งที่ทำ
- แยก CSV reader/normalizers/clean ออกเป็น `scripts/lib/tcas-source.ts` (import-tcas ใช้ร่วม)
- กฎ clean ใหม่: ยุบเว้นวรรคทุก field (D10), เก็บแถว min = max (D5), ทิ้งแถวสเกล GPAX max ≤ 4 (D3 — ทิ้ง 20 แถว)
- `trackKey(detail)` ใน `src/lib/normalize-faculty.ts` (+ tests) — "รูปแบบที่ 1"/"แบบที่ 1"/"รูปแบบ 1" → "รูปแบบ1"; boilerplate Admission → "" (default track)
- `scripts/reconcile-tracks.ts` (READ ONLY ทุก query): สร้างชุดข้อมูลเป้าหมายจาก CSV แล้ว diff กับ DB
  - lineage = Faculty เดิม (จับด้วย code+major / ชื่อ COTMES ที่ยุบเว้นวรรค / loose key); หลายแถวเดิม key เดียวกัน → รวมเข้าแถวที่มีคะแนนมากสุด (D10)
  - track ตัดสินทั้ง lineage: ปีใดมี 2+ รหัส → แยกตามรหัส (แก้กรณี import เก่ารวม …B/…Q ผิด); ปีใดมี 2+ แถวรหัสเดียว → แยกตาม trackKey
  - id เดิมเก็บไว้ให้ track default (URL เดิมยังใช้ได้) — track อื่นเป็นแถวใหม่

### ผล dry-run
- CSV หลัง clean 22,345 แถว (ข้าม 2 มหาลัยที่ไม่มีใน DB: มหาวิทยาลัยเซาธ์อีสท์บางกอก, วิทยาลัยเทคโนโลยีสยาม)
- Faculty เป้าหมาย 8,086 (คง id เดิม 4,988 + ใหม่ 3,098) — หลักสูตรที่แยก track 733; lineage ใหม่ 700 (= ข้อมูลที่ import เก่าเขียนทับจนหายจาก DB เช่น ม.อ. ศศ.บ. ภาษาจีน 10100110901802H)
- รวมแถวที่แตก 59 แถว (refs: PredictionHistory 0, FacultyMBTIMatch 4, FacultyRequirement 8)
- Faculty ที่ไม่อยู่ใน CSV 35 แถว — ไม่แตะ
- TcasScore: เหมือนเดิม 13,373 · ค่าเปลี่ยน 2,797 (รวม 2568 ที่ import-weights เขียนทับจาก API → กลับเป็นค่า CSV = D4) · เพิ่ม 6,047 · ย้ายออกจากแถวเดิม 1,673
- แถวซ้ำ track เดียวกันในปีเดียว 104 (0.5%) — ข้อความเหมือนกันทุกคอลัมน์ที่อ่านได้ (2565 ต่างแค่ project_id) → เก็บแถวที่ที่นั่งมากสุด
- ตัวอย่าง มมส. วิทยาการคอมพิวเตอร์: default [2564, 2565] · รูปแบบ1 [2566–2569: 51, 49, 57, 28] · รูปแบบ2 [2566–2569: 95, 94, 96, 76]

### Schema changes
- ไม่มี

### หมายเหตุ
- ยังไม่มีขั้น apply — ต้องได้รับอนุมัติก่อนเขียน production
- ก่อน apply: backup Faculty/TcasScore/FacultyRequirement/FacultyMBTIMatch/PredictionHistory ที่เกี่ยวข้อง, ย้าย MBTI match/requirement ของแถวที่ถูกรวม, slug ใหม่ต้อง unique ต่อ university, revalidate cache tags faculties/tcas-scores
- track ใหม่ยังไม่มี FacultyRequirement (weights) — ต้องรัน import-weights ใหม่ให้ผูกตามรหัส

---

## 2026-11-28 — D2 + D10 APPLY: แยกโครงการ + รวมแถวที่แตก (เขียน production แล้ว)

### สิ่งที่ทำ
- ผู้ใช้อนุมัติ apply; เปลี่ยนจากทดสอบบน Supabase branch (branch ไม่มีข้อมูล production) เป็น **rehearsal บน production ใน transaction แล้ว ROLLBACK** — รอบแรก verify ไม่ผ่าน (เหลือแถว GPAX 1 แถว) → แก้ → รอบสองผ่านทุกข้อ → ยืนยัน DB ไม่เปลี่ยน
- รัน `npx tsx --env-file=.env.local scripts/reconcile-tracks.ts --commit` — plan + apply + verify ใน transaction เดียว
- Backup ก่อนเขียน: `backups/reconcile-2026-11-28T09-17-37-090Z.json` (7.8 MB — Faculty, TcasScore, FacultyRequirement, FacultyMBTIMatch, PredictionHistory id/facultyId; gitignored)

### ผล (COMMITTED)
- Faculty: 5,082 → 8,120 (+3,098 track ใหม่, −59 แถวซ้ำที่รวมแล้ว, −1 คณะว่างที่มีแค่ข้อมูล GPAX)
- ติดชื่อ track (detail) ให้คณะเดิม 409 แถว; id เดิมทุกแถวที่ยังอยู่ไม่เปลี่ยน
- TcasScore: 18,039 → 22,284 (ลบ 17,971 ของคณะที่เกี่ยวข้อง แล้วใส่ใหม่ 22,217 จาก CSV; ลบแถว GPAX นอกแผน 1)
- ย้าย FacultyMBTIMatch 2 แถวไปแถวหลัก (อีก 2 ซ้ำกับที่มีอยู่จึงลบ); PredictionHistory ไม่ถูกย้าย (0 แถวเกี่ยวข้อง)
- Verify หลังเขียน: faculties without scores 0 · dup slugs 0 · GPAX rows 0 · min > max 0 · orphan predictions 0 · จำนวนคะแนนตรงที่คาด
- ตัวอย่าง มมส. วิทยาการคอมพิวเตอร์: default (id เดิม) 2564–65 · รูปแบบที่ 1 [51, 49, 57, 28] · รูปแบบที่ 2 [95, 94, 96, 76]
- ผลพ่วง: คะแนน 2568 ที่ import-weights เคยเขียนทับจาก API กลับเป็นค่า CSV (D4 ส่วนข้อมูล); GPAX (D3) และ min = max (D5) เข้าแล้ว

### Schema changes
- ไม่มี (`avgScore` ยัง NOT NULL — แถวใหม่ใส่ (min+max)/2 ไว้เพราะคอลัมน์บังคับ; UI ไม่ใช้แล้วตั้งแต่ D1 → drop ใน schema step)

### หมายเหตุ / ต้องทำต่อ
- **Cache**: กด Revalidate (faculties, tcas-scores) ในหน้า admin บน production ไม่งั้นข้อมูลเก่าค้างได้ถึง 30–60 นาที
- **Production ยังรัน code จาก main**: ยังไม่มี displayProgram/joinLabel/เกณฑ์ใหม่ → track ใหม่จะแสดงด้วย label แบบเดิมจนกว่าจะ merge branch นี้
- **FacultyRequirement**: track ใหม่ 3,098 แถวยังไม่มี weights → ต้องปรับ import-weights ให้ผูกตามรหัสหลักสูตรของแต่ละ track แล้วรัน (และห้ามเขียน TcasScore — D4)
- `import-tcas.ts` ยังไม่แยก track — ห้ามรัน import เดิมทับ ไม่งั้นจะรวม track กลับ; รอบหน้าให้ใช้ reconcile-tracks.ts
- 104 แถวที่ track ซ้ำในปีเดียว (ข้อความเหมือนกันทุกคอลัมน์) — เก็บแถวที่นั่งมากสุด
- ย้อนกลับ: ใช้ไฟล์ backup (ยังไม่มี restore script)

---

## 2026-11-28 — FacultyRequirement: import weights TCAS70 แบบรู้จัก track (เขียน production แล้ว)

### สิ่งที่ทำ
- เขียน `scripts/import-weights.ts` ใหม่ แล้วรัน `--commit` (ผู้ใช้อนุมัติ)
  - แหล่ง: mytcas `rounds/[code].json` — เลือกรอบ 3 ปีล่าสุดอัตโนมัติ (ตอนนี้ `3_2570`; script เดิม hardcode `3_2569` ที่หายไปแล้ว)
  - จับคู่โครงการกับ Faculty track: `trackKey(Faculty.detail) === trackKey(project_name_th)`; ไม่ชัด → ไม่แตะ
  - ไม่เขียน TcasScore อีก (D4); `ly-programs` ตอบ 403 แล้ว → estMinScore คงค่าเดิม
  - ข้าม weights ที่มี key คำนวณไม่ได้ (priority_score, ged_score, วิชาเฉพาะ su/tu, vnet)
- Backup ก่อนเขียน: `backups/weights-2026-11-28T09-41-03-736Z.json` (FacultyRequirement ทั้งตาราง)

### ผล (COMMITTED)
- เขียน 3,508 แถว: create 1,391 · update 2,117 (unchanged 621)
- FacultyRequirement: 4,287 → 5,678 แถว (ปี 2570: 3,188 · 2569: 265 · 2568: 55 สำหรับหลักสูตรที่ยังไม่ประกาศปีใหม่)
- Faculty ที่ยังไม่มี weights: 2,442 (ไม่มีบน mytcas 2,460 code-faculty / track ไม่ชัด 119 / ไม่มีโครงการตรง 1,180 / key คำนวณไม่ได้ 232 — นับซ้อนกับที่มี weights เก่าอยู่แล้ว)
- ตรวจ: มมส. วิทยาการคอมพิวเตอร์ รูปแบบที่ 1 = {tgat 40, tpat3 60}, รูปแบบที่ 2 = {gpax 20, gpa22 60, gpa23 20} (ตรงกับ mytcas)

### Schema changes
- ไม่มี

### หมายเหตุ
- weights มี key เกรด (gpax, gpa21–29) → ต้องใช้ตัวคำนวณใหม่ใน `src/lib/subjects.ts` (หารด้วยคะแนนเต็ม 4) — production ที่ยังรัน main จะคำนวณเกรดผิด + แสดง "gpa22" ดิบ จนกว่าจะ merge
- Cache: getFacultyRequirement cache 1 ชม. tag `faculties` → กด Revalidate ใน admin

---

## 2026-12-01 — Faculty.campus + reconcile idempotent (เขียน production แล้ว)

### สิ่งที่ทำ
- `npx prisma migrate deploy` → migration `20261201_faculty_campus` (`ALTER TABLE "Faculty" ADD COLUMN IF NOT EXISTS "campus" TEXT`)
- `scripts/reconcile-tracks.ts --commit` (ผู้ใช้อนุมัติ) — backup `backups/reconcile-2026-12-01T09-54-55-951Z.json`
  - reconcile แก้ให้ idempotent (จับคู่ track ด้วย signature + ปีที่ทับ, set ใช้แล้วแบบ global, relabel ทุกแถวของโปรแกรมที่แยก track) และตรวจ second pass ใน transaction เดียวกันก่อน commit

### Schema changes
- Model Faculty: เพิ่ม field `campus` (String?, nullable) — วิทยาเขตจาก CSV ปีล่าสุด

### ผล (COMMITTED)
- campus: ตั้งให้ 7,989 คณะ (ค่ามาจาก CSV ทุกแถว ไม่ได้เดา)
- รวมแถวที่แตก 87 → Faculty 8,120 → 8,034 (refs: PredictionHistory 0, MBTI 0; FacultyRequirement 76 แถวของแถวที่ถูกรวมถูกลบเพราะแถวหลักมีของตัวเองอยู่แล้ว)
- relabel 173 · สร้างใหม่ 1 · คะแนนแก้ 14 · TcasScore คงที่ 22,284
- Verify ผ่านทุกข้อ · second pass = 0 ทุกค่า
- หลัง commit: dry-run ซ้ำ = ไม่มีอะไรต้องเปลี่ยน (same 22,217 · changed/added/removed 0) → idempotent ยืนยันแล้ว
- ความถูกต้อง: ตรง CSV 22,270 / 22,284 — 14 แถวที่เหลือ (2568) อยู่ใน 34 คณะที่ไม่อยู่ใน CSV (ข้อมูลจาก mytcas API ยุคก่อน) ที่ script ไม่แตะ

### หมายเหตุ
- พบและแก้: `deduplicateFacultyRows` ไม่รวม campus ใน key → ซ่อนคณะต่างวิทยาเขต (วพบ. พยาบาลแสดง 1 จาก 30 วิทยาลัย) — แก้ใน code (ยังไม่ deploy)
- ยังเหลือ 271 กลุ่มข้อความเหมือนกันทุก field แต่คนละรหัส — สาเหตุ: รหัสหลักสูตรเปลี่ยนข้ามปี (เช่น มก. …3101A ปี 2565 → …3102A ปี 2566+) ทำให้หลักสูตรเดียวแตกเป็นหลายแถว
- Cache: ต้องกด Revalidate (faculties) ใน admin อีกรอบ
- เว็บจริงที่รัน main ไม่ได้ใช้ campus → ไม่กระทบ; Preview/production ของ branch นี้ต้องมีคอลัมน์แล้ว (มีแล้ว)

---

## 2026-12-02 — ตาราง RateLimit (migration ลง production แล้ว)

### สิ่งที่ทำ
- ผู้ใช้เลือก rate limit แบบตารางใน Supabase (แทน Upstash)
- migration `20261202_rate_limit` (เขียนเอง — ประวัติ migration ไม่ตรงกับ DB จริง ใช้ `migrate dev` ไม่ได้) → `npx prisma migrate deploy`
- `src/server/rate-limit.ts`: fixed window ด้วย upsert เดียวแบบ atomic (`INSERT … ON CONFLICT DO UPDATE … RETURNING count`), fail-open ถ้า query ล้ม, ลบแถวที่หมดอายุเกิน 1 วันแบบสุ่ม 1%
- ทดสอบจริง: QR route 12 ครั้ง → 307 ×10, 429 ×2; ลบแถวทดสอบ (`ebook-qr:::1`) แล้ว — ตารางว่าง

### Schema changes
- เพิ่ม Model RateLimit: `key` String @id, `count` Int @default(0), `resetAt` DateTime, `@@index([resetAt])`

### หมายเหตุ
- key = "<bucket>:<ip>" จาก x-forwarded-for (Vercel); เพดาน: mbti-save 20/ชม., mbti-claim 20/ชม., ebook-qr 10/10 นาที, pending-history 30/ชม.
- ยังไม่จำกัด analyzeAction (อ่านอย่างเดียวเป็นหลัก — ถ้าต้องการให้เพิ่ม bucket ใหม่)
