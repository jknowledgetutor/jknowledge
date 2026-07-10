# Performance Optimization Plan

อัปเดต: 2026-07-10

เป้าหมายของแผนนี้คือทำให้การโหลดข้อมูลแต่ละหน้าของ Jknowledge เร็วขึ้น โดยเน้นจุดที่กระทบผู้ใช้จริงก่อน ได้แก่หน้าเปรียบเทียบคณะ, หน้า dashboard, หน้า analyze/compare, และหน้า scores ที่มีรายการจำนวนมาก

---

## หลักการ

- ลดจำนวน database roundtrip ต่อหน้า
- ลด payload ที่ดึงจาก database โดยเลือกเฉพาะ field ที่ใช้จริง
- ย้ายงานคำนวณซ้ำ ๆ จาก runtime ไปเป็น precomputed data ตอน import/seed
- ใช้ cache เฉพาะข้อมูล public/catalog data และไม่ cache ข้อมูล user-specific
- ทำให้ perceived performance ดีขึ้นด้วย streaming, Suspense, และ lazy loading
- ใส่ input cap ให้ server actions ที่รับ payload จาก client

---

## Priority 1: Precompute Canonical Major Data

### ปัญหา

หน้า `/analyze/major/[slug]` ใช้ `getMajorComparison(slug)` ใน `src/server/queries.ts`

ปัจจุบัน query `Faculty` ด้วย `name` แล้ว include:

- `university`
- `scores`
- `requirement`

จากนั้นค่อย filter ด้วย canonical key ใน JavaScript

ผลคือ cache miss แต่ละครั้งต้องดึงข้อมูลมากกว่าที่ต้องใช้จริง โดยเฉพาะสาขายอดนิยมที่มีหลายมหาวิทยาลัยและหลาย variant

หน้า `/analyze/major` และ sitemap ก็มีปัญหาคล้ายกัน เพราะ `getPopularMajorSlugs()` ดึง faculty ทั้งหมดมา group ใน JavaScript

### แนวทาง

เพิ่มข้อมูล derived สำหรับ major comparison:

ตัวเลือก A: เพิ่ม column ใน `Faculty`

- `canonicalMajorKey String?`
- index ที่ `canonicalMajorKey`

ตัวเลือก B: เพิ่ม table summary

- `MajorCanonical`
- fields:
  - `key`
  - `slug`
  - `name`
  - `specialty`
  - `uniCount`
  - `facultyCount`
  - `updatedAt`

แนะนำเริ่มด้วยตัวเลือก A เพราะกระทบน้อยกว่า

### งานที่ต้องทำ

1. เพิ่ม `canonicalMajorKey` ใน Prisma schema
2. เพิ่ม migration และ index
3. ตอน import/seed faculty ให้คำนวณ `getCanonicalMajorKey(...)` แล้วบันทึกลง DB
4. แก้ `getMajorComparison(slug)` ให้ query ด้วย `canonicalMajorKey`
5. แก้ `getPopularMajorSlugs()` ให้ group จาก column/table ที่ precomputed แล้ว
6. เพิ่ม test สำหรับ canonical key migration/import logic

### ไฟล์ที่เกี่ยวข้อง

- `prisma/schema.prisma`
- `src/server/queries.ts`
- `src/lib/major-canonical.ts`
- `scripts/import-tcas.ts`
- `scripts/seed-mbti-matches.ts` ถ้ามีการอ้างอิง faculty mapping

### Expected Impact

- หน้า `/analyze/major/[slug]` เร็วขึ้นมากตอน cache miss
- sitemap generation เบาลง
- ลด memory/CPU ใน server จาก JS grouping/filtering

### Validation

- `npm test`
- `npm run build`
- วัดเวลา `getMajorComparison()` ก่อน/หลังด้วย script หรือ log เฉพาะ dev
- ตรวจ query plan ว่าใช้ index `canonicalMajorKey`

---

## Priority 2: Batch Compare Hydration

### ปัญหา

หน้า `/analyze/compare` ตอน hydrate จาก URL หรือ sessionStorage โหลดข้อมูลต่อ slot แบบนี้:

1. `getFacultyMetaAction(facultyId)`
2. `getFacultyRequirementAction(facultyId)`

ถ้ามี 4 slots จะกลายเป็นได้ถึง 8 server action calls และหลาย database/cache lookups

### แนวทาง

สร้าง server action ใหม่:

```ts
getCompareSlotsAction(facultyIds: string[]): Promise<CompareSlotPayload[]>
```

ให้ query ครั้งเดียวด้วย:

```ts
prisma.faculty.findMany({
  where: { id: { in: facultyIds } },
  select: {
    id: true,
    universityId: true,
    name: true,
    program: true,
    majorName: true,
    detail: true,
    requirement: {
      select: { year: true, weights: true, estMinScore: true },
    },
  },
})
```

### งานที่ต้องทำ

1. เพิ่ม server action `getCompareSlotsAction`
2. จำกัด `facultyIds` ไม่เกิน `COMPARE_MAX_SLOTS`
3. แก้ `compare-client.tsx` hydration ให้เรียก action เดียว
4. คง fallback/guard กรณี faculty id ไม่ถูกต้อง
5. เพิ่ม unit test ให้ helper ที่ preserve slot order

### ไฟล์ที่เกี่ยวข้อง

- `src/server/actions.ts`
- `src/features/compare/components/compare-client.tsx`
- `src/features/compare/lib/storage.ts`

### Expected Impact

- Shared compare URL เปิดเร็วขึ้น
- ลด request waterfall บน client
- ลด server action overhead

### Validation

- เปิด `/analyze/compare?ids=...` แล้วดู Network ว่าจำนวน action calls ลดลง
- ทดสอบ hydrate จาก sessionStorage
- ทดสอบ slot order ยังตรงกับ URL

---

## Priority 3: Consolidate Dashboard Data Loader

### ปัญหา

หน้า `/dashboard` โหลดข้อมูลเป็น 2 wave:

Wave 1:

- `currentUser()`
- `getDashboardHistory(clerkId)`
- `getLatestMBTIResultForClerkUser(clerkId)`

Wave 2 หลังรู้ MBTI type:

- `getMBTIProfileByType(type)`
- `getTopFacultiesForType(type, 4)`

ทำให้ TTFB ของ dashboard ขึ้นกับหลาย roundtrip และมี waterfall หลังรู้ `latestMBTI`

### แนวทาง

สร้าง `getDashboardPageData(clerkId)` ที่รวมข้อมูล DB ในที่เดียว:

- user DB record
- latest 20 prediction history
- latest MBTI result
- MBTI profile summary
- top faculties for MBTI type

ถ้าต้องใช้ชื่อผู้ใช้จาก Clerk จริง ๆ ให้ยังเรียก `currentUser()` ได้ แต่ UI ส่วนหลักไม่ควรถูก block โดย Clerk profile ถ้า DB มี name/email จาก webhook แล้ว

### งานที่ต้องทำ

1. เพิ่ม `getDashboardPageData(clerkId)` ใน `src/server/queries.ts` หรือไฟล์ใหม่ `src/server/dashboard-queries.ts`
2. ใช้ Prisma query เดียวเพื่อดึง user + predictions เท่าที่ทำได้
3. ดึง latest MBTI และ top faculties แบบ parallel ภายใน loader
4. แก้ `src/app/dashboard/page.tsx` ให้ใช้ loader เดียว
5. fallback ชื่อผู้ใช้จาก Clerk เฉพาะเมื่อ DB ไม่มี name

### ไฟล์ที่เกี่ยวข้อง

- `src/app/dashboard/page.tsx`
- `src/server/queries.ts`
- `src/server/mbti-queries.ts`
- `src/app/api/webhooks/clerk/route.ts`

### Expected Impact

- Dashboard TTFB ลดลง
- ลด duplicated user lookup
- ลด waterfall จาก MBTI data

### Validation

- วัด server timing ก่อน/หลัง
- signed-in user ที่มี/ไม่มี MBTI ต้องแสดงผลเหมือนเดิม
- dashboard history delete แล้วยัง revalidate ถูกต้อง

---

## Priority 4: Denormalize Latest Score For List Pages

### ปัญหา

หน้า `/scores/[universitySlug]` ใช้ `getFacultiesByUniSlug()` ซึ่ง include `scores` แบบ `orderBy year desc take 1` ต่อ faculty

ถ้าข้อมูลโตขึ้น รายการมหาวิทยาลัยใหญ่ ๆ จะโหลดหนักขึ้น เพราะต้อง join/lookup scores เพื่อเอา latest score ทุกแถว

### แนวทาง

เก็บ latest score summary ไว้ล่วงหน้า:

ตัวเลือก A: เพิ่ม field ใน `Faculty`

- `latestScoreYear`
- `latestMinScore`
- `latestAvgScore`
- `latestSeats`
- `scoreCount`

ตัวเลือก B: เพิ่ม table/view `FacultyLatestScore`

แนะนำตัวเลือก B ถ้าต้องการแยก normalized data ออกจาก derived display data

### งานที่ต้องทำ

1. เพิ่ม table หรือ fields สำหรับ latest score summary
2. update ตอน import TCAS data
3. แก้ `getFacultiesByUniSlug()` ให้ไม่ include `scores`
4. แก้ `getMinScoresLatest()` ถ้าสามารถใช้ summary ได้
5. เพิ่ม data health check ใน admin dashboard ว่า latest summary sync กับ `TcasScore`

### ไฟล์ที่เกี่ยวข้อง

- `prisma/schema.prisma`
- `src/server/queries.ts`
- `scripts/import-tcas.ts`
- `src/server/admin-queries.ts`

### Expected Impact

- หน้า university score list เร็วขึ้น
- ลด join ต่อ faculty
- predictable performance เมื่อจำนวน score records เพิ่ม

### Validation

- เปรียบเทียบ count/list กับ query เดิม
- ตรวจ sample มหาวิทยาลัยใหญ่ เช่น Chula, Mahidol, Kasetsart
- admin data health ไม่มี mismatch

---

## Priority 5: Request-Scoped Deduplication For Result Pages

### ปัญหา

หน้า `/result/[id]` query MBTI result ใน `generateMetadata()` และ query ซ้ำใน page component

ถึงจะเป็น query เล็ก แต่เป็น pattern ที่ทำให้ request หนึ่งทำงานซ้ำ

### แนวทาง

ใช้ React `cache()` หรือ helper request-scoped loader:

```ts
export const getResultPageData = cache(async (id: string) => {
  // query result + profile once per request
})
```

### งานที่ต้องทำ

1. สร้าง `src/server/result-queries.ts`
2. รวม result + profile lookup
3. ให้ `generateMetadata()` และ page ใช้ loader เดียวกัน
4. ทำแบบเดียวกันกับ OG image ถ้าใช้ route เดียวกันได้

### ไฟล์ที่เกี่ยวข้อง

- `src/app/result/[id]/page.tsx`
- `src/app/result/[id]/opengraph-image.tsx`
- `src/server/mbti-queries.ts`

### Expected Impact

- ลด duplicated query
- ทำให้ code ดูแลง่ายขึ้น
- เป็น pattern สำหรับหน้า dynamic อื่น ๆ

### Validation

- metadata ถูกต้อง
- invalid id ยัง `notFound()`
- share URL ยัง render เหมือนเดิม

---

## Priority 6: Clamp Public Server Action Inputs

### ปัญหา

server actions บางตัวรับ payload จาก client โดยไม่จำกัดขนาด:

- `getMultipleAnalysisAction(entries)`
- `getTopFacultiesAction(type, limit)`
- `getMBTIInsightsAction(type, limit)`

UI ปกติส่งข้อมูลน้อย แต่ client ที่แก้ payload เองสามารถส่ง array/limit ใหญ่ ทำให้ DB/cache fan-out หนัก

### แนวทาง

เพิ่ม validation และ clamp:

- compare entries ไม่เกิน `COMPARE_MAX_SLOTS`
- MBTI limit ไม่เกิน 20
- score ต้องอยู่ในช่วงที่รองรับ เช่น 0-100 หรือ 0-300 ตามระบบคะแนนจริง
- MBTI type ต้องอยู่ใน 16 types

### งานที่ต้องทำ

1. เพิ่ม constants ฝั่ง server เช่น `MAX_COMPARE_ENTRIES`, `MAX_MBTI_RECOMMENDATIONS`
2. clamp input ก่อน query
3. ถ้า input invalid ให้ return empty/null แบบไม่ throw
4. เพิ่ม tests สำหรับ validation helper

### ไฟล์ที่เกี่ยวข้อง

- `src/server/actions.ts`
- `src/features/mbti/actions/get-faculties.ts`
- `src/features/mbti/actions/get-insights.ts`
- `src/types/mbti.ts`

### Expected Impact

- ลดความเสี่ยง slow query จาก payload ผิดปกติ
- ช่วยให้ระบบนิ่งช่วง traffic สูง

### Validation

- ส่ง payload ใหญ่ใน dev แล้ว server action ยังตอบเร็ว
- UI ปกติไม่เปลี่ยน behavior

---

## Priority 7: Metadata And Static Asset Optimization

### ปัญหา

Build warning แจ้งว่า `metadataBase` ไม่ได้ตั้ง ทำให้ social image resolve เป็น localhost ตอน build

นอกจากนี้ MBTI asset path ตอนนี้มีความเสี่ยงเรื่อง case-sensitive path:

- code ใช้ lowercase
- files เป็น uppercase

### แนวทาง

1. ตั้ง `metadataBase` ใน root metadata จาก `SITE_URL`
2. แก้ MBTI image path ให้ตรง case ของไฟล์จริง
3. ตรวจ OG image routes หลัง build

### ไฟล์ที่เกี่ยวข้อง

- `src/app/layout.tsx`
- `src/lib/site.ts`
- `src/features/mbti/components/mbti-character.tsx`
- `src/features/mbti/components/mbti-shareable-card.tsx`
- `public/mbti/*`

### Expected Impact

- social preview ถูกต้อง
- ลด 404 บน production
- เพิ่ม reliability ของ static assets

### Validation

- `npm run build` ไม่มี metadataBase warning
- เปิด `/mbti/INTJ` แล้วรูปโหลดได้ใน production-like environment
- ตรวจ Network ไม่มี 404 จาก `/mbti/*.svg`

---

## Priority 8: Add Lightweight Server Timing

### ปัญหา

ตอนนี้รู้จาก code ว่าหน้าไหนอาจช้า แต่ยังไม่มีตัวเลขต่อ loader/page ที่วัดซ้ำได้

### แนวทาง

เพิ่ม timing helper เฉพาะ dev/admin:

```ts
async function timed<T>(label: string, fn: () => Promise<T>): Promise<T>
```

ใช้กับ query สำคัญ:

- `getMajorComparison`
- `getPopularMajorSlugs`
- `getDashboardPageData`
- `getFacultiesByUniSlug`
- `getMultipleAnalysisAction`

### งานที่ต้องทำ

1. สร้าง helper ใน `src/server/perf.ts`
2. log เฉพาะ `NODE_ENV !== "production"` หรือ flag `ENABLE_SERVER_TIMING`
3. เพิ่ม baseline log ก่อนเริ่ม optimize
4. จดผลหลัง optimize ใน history log

### Expected Impact

- ตัดสินใจจากตัวเลขจริง
- ลดการ optimize แบบเดา

### Validation

- dev log อ่านง่าย
- production ไม่ log noisy data

---

## Suggested Execution Order

1. Fix static asset path และ `metadataBase`
2. Clamp public server action inputs
3. Batch compare hydration
4. Consolidate dashboard data loader
5. Precompute `canonicalMajorKey`
6. Denormalize latest score summary
7. Request-scoped dedupe สำหรับ result pages
8. Add server timing และเก็บ baseline

---

## Success Metrics

ใช้ตัวเลขเหล่านี้เป็นเป้าหมายคร่าว ๆ:

| Area | Current Risk | Target |
|---|---|---|
| `/analyze/compare?ids=...` hydrate | หลาย server action calls | 1 batch call |
| `/dashboard` data loading | 2-wave waterfall | single page-data loader |
| `/analyze/major/[slug]` cache miss | JS filter หลัง query ใหญ่ | indexed query by canonical key |
| `/scores/[universitySlug]` list | include latest score per faculty | read latest summary directly |
| server actions | payload ไม่ cap | clamp ทุก public action |
| build warnings | metadataBase warning | clean build warning สำหรับ metadata |

---

## Notes

- ข้อมูล user-specific ห้ามเอาเข้า `unstable_cache`
- Public catalog data เช่น universities, faculties, score history cache ได้
- ถ้า optimize schema/import ต้องมี migration + data backfill เสมอ
- ก่อนทำ optimization ใหญ่ ควรเก็บ baseline timing ก่อนอย่างน้อย 3 routes:
  - `/analyze/major/[slug]`
  - `/analyze/compare?ids=...`
  - `/dashboard`
