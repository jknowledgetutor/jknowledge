# TCASfolio E-book — Access Control & Analytics

เอกสารนี้ครอบคลุมฟีเจอร์ `/tcas-folio` (วิดีโอสอนทำพอร์ตโฟลิโอ + e-book PDF) เน้นที่ access control สำหรับการขาย e-book และแผนการ track การเข้าถึง

> Last updated: 2026-06-25

---

## สถานะปัจจุบัน — Access Control (✅ implemented)

ผู้ใช้แบ่งเป็น 3 ระดับ:

| สถานะ | เห็นวิดีโอ/พรีวิว PDF | ดาวน์โหลด PDF ได้ |
|------|----------------------|-------------------|
| ไม่ login | ❌ (ขึ้น sign-in) | ❌ |
| login ปกติ | ✅ (พรีวิวแบบ `.webp` ทีละหน้า) | ❌ |
| login + สแกน QR บนการ์ดจริง | ✅ | ✅ |

**กลไก:** QR บนการ์ด encode เป็น `https://<host>/api/qr/ebook?code=<EBOOK_QR_SECRET>` → [route.ts](../../src/app/api/qr/ebook/route.ts) เช็ค secret แล้ว set cookie `ebook_access` (httpOnly, 1 ปี) → redirect ไป `/tcas-folio` → [page.tsx](../../src/app/tcas-folio/page.tsx) อ่าน cookie ส่งเป็น `hasEbookAccess` ลงไปจน [pdf-preview-card.tsx](../../src/features/tcas-folio/components/pdf-preview-card.tsx) คุมปุ่มดาวน์โหลด ไฟล์จริงถูกป้องกันอีกชั้นที่ [download/route.ts](../../src/app/api/tcas-folio/download/route.ts) (เช็ค auth + cookie ฝั่ง server ก่อนคืนไฟล์ ไม่ expose Blob URL ใน client bundle)

**ข้อจำกัดที่รู้อยู่แล้ว:** การ์ด QR ที่พิมพ์ไปแล้วก่อนหน้า (ไม่มี `?code=`) จะยังไม่ได้สิทธิ์ดาวน์โหลด — ต้องพิมพ์การ์ดใหม่ทับ และตั้ง `EBOOK_QR_SECRET` จริงบน production ก่อน launch

---

## แผนถัดไป — Analytics / Tracking (⏳ not started)

ตอนนี้ `/tcas-folio` **ไม่มี** event tracking เลย (เทียบกับ `/analyze`, `/mbti`, `/compare` ที่มี event ครบใน [analytics.ts](../../src/lib/analytics.ts)) ต้องทำเพิ่มเพื่อรู้ funnel ของคนดู/โหลด e-book

### Checklist

- [ ] **`trackEbookPreviewOpen()`** — ยิงตอนเปิด fullscreen PDF reader ใน `pdf-preview-card.tsx` (`setFullscreen(true)`)
- [ ] **`trackEbookDownload()`** — ยิงตอน `handleDownload` สำเร็จ (หลัง blob สร้างเสร็จ ก่อน `a.click()`)
- [ ] **`trackEbookLocked()`** (optional) — ยิงตอนคน login ปกติเห็นว่าไม่มีปุ่มดาวน์โหลด (ใช้วัด conversion สำหรับ upsell ซื้อการ์ด/e-book)
- [ ] เพิ่มทั้ง 3 ฟังก์ชันด้านบนตาม pattern เดิมใน `analytics.ts` (`trackEvent()` → ยิงคู่ GA4 + Meta Pixel) — **ข้อจำกัด: นับได้แค่คนที่ accept analytics consent** (ดู [privacy.md](privacy.md))
- [ ] **QR scan counter (server-side, ไม่ผ่าน consent)** — เพิ่ม counter ใน DB (Prisma) เพิ่ม 1 ทุกครั้งที่ [/api/qr/ebook/route.ts](../../src/app/api/qr/ebook/route.ts) ถูกเรียกด้วย code ที่ถูกต้อง — ให้เลขสแกนจริงที่ไม่ขาดหายจากคนปฏิเสธ cookie consent (ต้อง log การเปลี่ยน schema ลง `context/database.md` ตามกฎ)
- [ ] (ตัดสินใจ) จะแยก dashboard/รายงานยอด redeem ไว้ดูที่ไหน — อาจรวมกับ admin tooling ที่มีอยู่ หรือ query ตรงจาก DB ไปก่อน

### หมายเหตุ

- Event ฝั่ง client (GA/Meta) ใช้สำหรับดู **behavior funnel** (เปิดพรีวิว → โหลด)
- Counter ฝั่ง server ใช้สำหรับ **เลขที่ต้องแม่นยำ** (จำนวนการ์ดที่ถูก redeem จริง) — ไม่ทับซ้อนกัน ทำคู่กันได้
