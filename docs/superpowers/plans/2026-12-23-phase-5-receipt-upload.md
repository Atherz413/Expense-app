# Phase 5 — อัปโหลดสลิป + Cloudflare R2 — แผน

> **สถานะ: ผู้ใช้รับแล้ว (23 Dec 2026)** — Q1–Q5 = ก ทั้งหมด, S1–S7, D1–D15 + เงื่อนไข 5 ข้อ (ใส่ในแผนนี้แล้ว) / spec v2.41 / design-system 8.7, 1.5 และ session-guide 6.4 ได้รับอนุญาตแล้ว + ข้อจำกัด memory แบบ ก
> อิง: spec v2.41 ข้อ 5, 6.1, 7, 9, 10 F1, 11, 11.1 / SRS 0.3 FR-40, 42, 44, 45, NFR-20, 21 / design-system ข้อ 1.5, 5, 8 / session-guide ข้อ 4, 6.3, 6.4 / erd ข้อ 3
> branch `feat/phase-5-receipt-upload` จาก `origin/main` (`1ed8187`)

**เป้าหมาย:** เลือกหรือถ่ายรูปสลิป → api ตรวจไฟล์ → เก็บใน R2 → เห็นในหน้ารายการ เปิดดูรูปได้ ลบได้

**ไม่ทำรอบนี้ (Phase 6):** เรียก Claude, สถานะ PROCESSING / EXTRACTED / FAILED, poll ทุก 2 วินาที, ฟอร์มยืนยัน, ปุ่ม "ลองใหม่"

**ไม่มี migration:** ตาราง `Receipt` และ index (`userId`, `createdAt`), (`userId`, `status`) มีตั้งแต่ Phase 0

---

## 1. แบบหน้าจอ

**HTML ครบ ไม่ขาดไฟล์** — `../Stitch_code/Slips/` 7 ไฟล์ ตรงกับภาพ `Figma_img/Screenshot 2569-12-15 at 16.41.16.png` ทั้ง 7 frame (เปิด HTML และ render ที่ 360 px ครบแล้ว)

| Frame | Phase |
|---|---|
| Slips, Slips — Loading, — Empty, — Error | 5 |
| Confirm Slip — Reading, — AI Result, — Failed | 6 (รอบนี้ยืมแค่กรอบรูปและปุ่ม "ลบสลิป") |

**ไม่มี frame เลย:** กำลังอัปโหลด, อัปโหลดไม่สำเร็จ, ครบลิมิต, dialog ยืนยันลบสลิป, หน้าดูรูปสลิป

### จุดที่ Stitch ขัดกับ spec / design-system (DS) หรือขัดกันเอง

| # | จุด | Stitch | spec / DS | แนะนำ |
|---|---|---|---|---|
| S1 | ชื่อหน้าใน header | frame Slips เยื้องขวา ~10 px (ช่องว่างขวา 24 px) / อีก 3 frame อยู่กลาง | DS 8.1 | ใช้ `PageShell` เดิม ชื่ออยู่กลาง |
| S2 | ป้าย "กำลังอ่าน..." | ใช้กับสลิปที่ AI กำลังอ่าน | DS 1.5: UPLOADED ใช้ป้ายเดียวกัน แต่ Phase 5 ไม่มี AI | ดู Q1 |
| S3 | การลบสลิป | หน้ารายการไม่มี ⋯ / "ลบสลิป" อยู่ใน Confirm Slip เท่านั้น | spec ข้อ 7 ลบได้เมื่อยังไม่ CONFIRMED | ตาม Stitch: ลบในหน้าของสลิป (Q2) |
| S4 | ชื่อ "สลิปโอนเงิน" ใน Confirm Slip | มี | ไม่มี field ชนิดสลิป | Phase 5 ไม่แสดง / Phase 6 ใช้ "สลิป · ร้าน" แบบ widget D |
| S5 | ปุ่ม "ลบสลิป" | ปุ่มรองตัวอักษรแดง | DS 5.1: ปุ่มลบตัวแรกเป็นปุ่มรอง | ไม่ขัด ใช้แบบเดียวกับ "ลบรายการ" |
| S6 | ข้อความ empty "สแกนสลิปเพื่อให้ AI กรอกรายการให้" | มี | ยังไม่จริงจนถึง Phase 6 | คงตาม Stitch เพราะยังไม่ deploy |
| S7 | จำนวนแถว | ตัวอย่าง 5 แถว | spec: หน้าละ 20 | 20 / skeleton 5 แถวตาม Stitch |

ค่าที่ DS ยังไม่มีและจะใช้ตาม Stitch: ไอคอนกล้องในปุ่ม 16 px เส้น 2.2 / กล่องไอคอนในแถว 24 px ขอบ 2 ไอคอน `receipt-text` 16 px / ยอดไม่มีเครื่องหมาย − ("฿65.00") ไม่มียอดแสดง "—"

## 2. คำถามที่ต้องตัดสิน

### Q1. ยังไม่มี AI — สลิปที่อัปโหลดแล้วอยู่สถานะไหน แสดงว่าอะไร
- **ก (แนะนำ)** สถานะ `UPLOADED` ป้ายฟ้าเดิมแต่เขียน **"อัปโหลดแล้ว"** ชั่วคราว ติด `// 🔍 รีวิว:` แล้ว Phase 6 เปลี่ยนกลับเป็น "กำลังอ่าน..." — ไม่บอกผู้ใช้ว่ากำลังทำสิ่งที่ไม่ได้ทำ
- ข `UPLOADED` + "กำลังอ่าน..." ตาม DS 1.5 — ไม่ต้องแก้ทีหลัง แต่ป้ายค้างตลอดเหมือนแอปเสีย
- ค ตั้งเป็น `FAILED` ทันที ตามกฎ "ไม่ได้ตั้ง API key → FAILED" — ขึ้น badge และ widget D ทันที แต่ยังไม่มีฟอร์มให้กรอก และทำให้ "% AI อ่านสำเร็จ" ในหน้า Admin ต่ำกว่าจริง

ผลของ ก และ ข: badge บน Home และ widget D **ไม่นับ**สลิปที่อัปโหลดใน Phase 5 เพราะนับเฉพาะ FAILED + EXTRACTED ตาม spec / Phase 6 ต้องกำหนดว่าสลิป `UPLOADED` ที่ค้างอยู่จะเริ่มอ่านเมื่อไหร่ (จดไว้ข้อ 9)

### Q2. แตะแถวแล้วไปไหน
- **ก (แนะนำ)** หน้า `/slips/[id]` ชื่อ "สลิป" แสดงรูป วันที่อัปโหลด ป้ายสถานะ และปุ่ม "ลบสลิป" — ใช้ path เดียวกับ Confirm Slip ใน Phase 6 จึงเติมฟอร์มลงหน้าเดิมได้ และเป็นที่ทดสอบ presigned URL จากแอปจริง
- ข แตะไม่ได้ — ไม่มีที่ดูรูปหรือลบจากแอป ต้องทดสอบผ่าน Swagger

แถว CONFIRMED ไป Transaction Detail ตาม session-guide 6.4 / **ไม่แสดงใน Phase 5:** ฟอร์ม, "บันทึกรายการ", "ลองใหม่", แถบ "AI กรอกให้แล้ว", แถบเตือนเหลือง, "กำลังอ่านสลิป...", การแตะเพื่อขยายรูป (รูปเต็มความกว้างอยู่แล้ว)

### Q3. เน็ตช้าแล้วส่งซ้ำ กันสลิปซ้ำยังไง
ตัวอย่าง: อัปโหลดสำเร็จแล้วแต่คำตอบหายระหว่างทาง ผู้ใช้กดใหม่ → ต้องได้สลิป 1 ใบ และนับลิมิต 1 ครั้ง
- **ก (แนะนำ)** หลักเดียวกับ `POST /transactions` (spec ข้อ 11): หน้าเว็บสุ่ม UUID v7 ต่อการเลือกรูป 1 ครั้ง ส่งเป็น `id` (optional) / ส่งซ้ำได้สลิปเดิม ไม่นับเพิ่ม / id ของคนอื่นหรือที่ลบแล้ว → 404 — **ต้องแก้ spec ข้อ 5, 11** ที่เขียนว่า id ของ Receipt สร้างฝั่ง api / ไม่เปลี่ยน ER
- ข ปิดปุ่มระหว่างอัปโหลดอย่างเดียว — กันกดสองครั้งได้ แต่กันกรณีคำตอบหายไม่ได้
- ค เก็บ hash ของรูป — จับได้แม้เลือกรูปเดิมใหม่ แต่ต้องเพิ่ม field (ทำ ER เวอร์ชันใหม่)

ข้อจำกัดของ ก: เลือกรูปเดิมจากคลังใหม่ = id ใหม่ = สลิปใหม่ จึงต้องมี Q4

### Q4. อัปโหลดแล้วเน็ตหลุดหรือ timeout (ไม่รู้ว่าสำเร็จไหม)
- **ก (แนะนำ)** dialog "อัปโหลดไม่สำเร็จ" ปุ่ม "ยกเลิก" / "ลองใหม่" — "ลองใหม่" ส่งรูปเดิมด้วย id เดิม จึงไม่ได้สลิปซ้ำ / **ใช้กับเน็ตหลุด, timeout และ 500** / 400, 413, 429, 503 เป็น toast ตาม spec
- ข toast ทุกกรณี — ผู้ใช้ต้องเลือกรูปใหม่ ซึ่งได้ id ใหม่ และอาจได้สลิปซ้ำ

### Q5. ลิงก์ "ดูสลิป" ใน Transaction Detail
- **ก (แนะนำ)** ทำตอนนี้: API เพิ่ม `receiptId` ใน Transaction + ลิงก์ไป `/slips/[id]` ซึ่งไม่มีปุ่มลบเมื่อเป็น CONFIRMED — หน้าปลายทางทำอยู่แล้ว / แต่ Phase 5 ยังไม่มีรายการจากสลิปจริง จึงตรวจได้จาก test เท่านั้น
- ข ทำ Phase 6 พร้อมการยืนยันสลิป — ตรวจด้วยมือได้ทันที แต่ Phase 6 ใหญ่ขึ้น

## 3. รายละเอียดเล็ก (ตอบ "รับทั้งหมด" ได้)

| # | เรื่อง | ค่าที่เสนอ |
|---|---|---|
| D1 | 5 MB | 5 × 1024 × 1024 byte ตรวจทั้งเว็บและ api / เกิน → 413 "ไฟล์ใหญ่เกิน 5 MB" |
| D2 | เพดาน pixel | 50 ล้าน pixel (รูป iPhone 48 MP = 48.8 ล้านยังผ่าน) JPEG progressive / PNG interlaced 16 ล้าน / เกิน → 400 "รูปมีขนาดกว้างยาวเกินไป" |
| D3 | ไฟล์ผิดชนิด / เสีย | 400 "ใช้ได้เฉพาะไฟล์ JPG, PNG หรือ WEBP" / 400 "เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่" |
| D4 | HEIC จาก iPhone | ปุ่มรับ `image/jpeg,image/png,image/webp` ไม่ใส่ `image/heic` และไม่ใส่ `capture` (เลือกได้ทั้งกล้องและคลัง) → Safari แปลงเป็น JPEG ให้ / ถ้า HEIC หลุดมา → 400 ตาม D3 |
| D5 | รูปหมุนด้วย EXIF | เก็บต้นฉบับทุก byte ไม่หมุน เบราว์เซอร์หมุนตาม EXIF เอง / รูปที่ย่อหมุนให้ตรงก่อนย่อ |
| D6 | ชนิดและนามสกุลไฟล์ | มาจาก magic bytes เท่านั้น ไม่ใช้ชื่อไฟล์หรือ Content-Type ที่ส่งมา / ไม่เก็บชื่อไฟล์เดิม |
| D7 | R2 ใช้ไม่ได้ หรือ env ไม่ครบ | 503 "ที่เก็บรูปใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่ภายหลัง" ข้อความเดียวกันทั้งสองกรณี |
| D8 | R2 สำเร็จแต่ DB ล้มเหลว | ไม่ลบไฟล์ + log ตำแหน่งไฟล์ / ส่งซ้ำด้วย id เดิมจะใช้ไฟล์นั้นต่อ / ไม่ลบทันทีเพราะอาจไปลบไฟล์ของคำขอซ้ำที่เพิ่งสำเร็จ / ที่ค้างจริงคือกรณีผู้ใช้ไม่ลองใหม่ ไฟล์อยู่ใน private bucket ไม่มี URL |
| D9 | ลบสลิป | CONFIRMED → 409 "สลิปนี้ยืนยันแล้ว ลบได้จากรายการที่ผูกอยู่" / dialog "ลบสลิปนี้?" + "อัปโหลดเมื่อ 11 Dec 2026" ปุ่ม "ลบสลิป" แล้วกลับ `/slips` + toast "ลบสลิปแล้ว" |
| D10 | หลังอัปโหลดสำเร็จ | อยู่หน้าเดิม (อยู่หน้า 2 → กลับหน้า 1) + toast "อัปโหลดสลิปแล้ว" / ระหว่างรอปุ่มเป็น "กำลังอัปโหลด..." |
| D11 | เลือกรูป | ครั้งละ 1 รูป ตาม Stitch |
| D12 | ยอดในรายการ | `aiAmount` ตาม FR-44 / CONFIRMED ใช้ยอดของ Transaction เพราะผู้ใช้อาจแก้ค่าที่ AI อ่าน |
| D13 | ลำดับ | `createdAt` ใหม่ไปเก่า แล้ว `id` |
| D14 | timeout | api รอ R2 รวม retry ไม่เกิน 15 วินาที / เว็บรอการอัปโหลด 60 วินาที (คำขออื่นยัง 10) |
| D15 | ข้อความครบลิมิต | "อัปโหลดสลิปครบ 50 ใบของวันนี้แล้ว" โดยเลขมาจาก `RECEIPT_DAILY_LIMIT` (ไม่ตั้ง = 50) |

ข้อควรรู้ของ D1 + D4: รูปจากกล้อง 24–48 MP ที่แปลงเป็น JPEG แล้วอาจเกิน 5 MB และถูกปฏิเสธ — spec ข้อ 13 ให้ตัดสินเรื่องย่อรูปในเว็บตอน Phase 6 จึงไม่ทำรอบนี้

## 4. การออกแบบ api

| Method | Path | ทำอะไร |
|---|---|---|
| POST | `/receipts` | multipart `file` + `id?` → 201 |
| GET | `/receipts?page&limit` | รายการ แบ่งหน้า |
| GET | `/receipts/:id` | รายละเอียด ไม่มี `imageKey` |
| GET | `/receipts/:id/image-url` | `{ url, expiresAt }` + `Cache-Control: no-store` |
| DELETE | `/receipts/:id` | soft delete ไม่ลบไฟล์ใน R2 |

ทุกตัว `@Roles('USER')`, กรอง `userId` + `deletedAt`, ของคนอื่น → 404, Swagger ครบ

### ลำดับการอัปโหลด

1. ตรวจ token และ role (ก่อนอ่านไฟล์ คนที่ไม่ได้ login ส่งไฟล์เข้า memory ไม่ได้)
2. multer อ่านเข้า memory: 1 ไฟล์ ≤ 5 MB หยุดทันทีที่เกิน
3. env ของ R2 ไม่ครบ → 503
4. `id` นี้มีสลิปแล้ว → ตอบใบเดิม / นับลิมิตรอบแรก ครบแล้ว → 429 **โดยไม่เรียก sharp และไม่แตะ R2**
5. magic bytes → sharp อ่านขนาดจาก header → เกิน 50 ล้าน pixel (progressive / interlaced 16 ล้าน) หยุดก่อนแตกรูป → ย่อเป็น 720 px JPEG คุณภาพ 90 ซึ่งพิสูจน์ว่ารูปเปิดได้จริง (Phase 6 ใช้ผลนี้ส่ง AI)
6. **ส่งไฟล์ไป R2 ไม่มี DB transaction เปิดอยู่** ด้วย `If-None-Match: *` (มีไฟล์ชื่อนี้แล้วไม่เขียนทับ) / ได้ 412 = คำขอก่อนหน้าส่งไฟล์สำเร็จแล้ว ไปต่อ / ล้มเหลวอื่น → 503 ไม่มี Receipt
7. DB transaction สั้นๆ: `lockUser` → เช็ค `id` อีกครั้ง → **นับลิมิตอีกครั้ง** → สร้าง Receipt

- **ลบสลิป:** DB transaction เดียว: `lockUser` → อ่านสถานะ → CONFIRMED ได้ 409 ไม่งั้น soft delete (อ่านก่อนได้ lock จะชนกับการยืนยันสลิปใน Phase 6)
- **ลิมิตไม่หลุดเมื่อส่งพร้อมกัน:** ข้อ 7 ทำทีละคำสั่งต่อผู้ใช้ มี 49 ใบแล้วส่งพร้อมกัน 5 → ได้ 1 ใบ อีก 4 ได้ 429 (ไฟล์ของ 4 ใบนั้นค้างแบบ D8)
- **ขอบวัน:** ตั้ง `createdAt` เองหลังได้ lock และใช้เวลาเดียวกันหาช่วงวันไทย ไม่งั้นคำขอที่รอ lock ข้ามเที่ยงคืนจะถูกนับผิดวัน / นับรวมที่ลบแล้ว

### Memory ของการย่อรูป (วัด 23 Dec 2026, sharp 0.35.6)

ข้อจำกัดที่ผู้ใช้เลือก: ปิด cache ของ sharp + อ่านขนาดและย่อทีละ 1 รูป + progressive / interlaced ไม่เกิน 16 ล้าน pixel + ไม่เกิน 10 วินาทีต่อรูป

วัดกับ api ที่ build แล้ว process ใหม่ต่อแถว ส่ง `POST /receipts` พร้อมกัน 4 คำขอ (R2 จำลอง) บน macOS arm64 ก่อนส่ง api ใช้ ~307 MB (RSS) / รูป 50M = 8160 × 6120, 16M = 4000 × 4000 ไฟล์ไม่เกิน 5 MB

| รูป | ก่อนจำกัด เพิ่ม | หลังจำกัด เพิ่ม | api รวม |
|---|---|---|---|
| JPEG 50M | 151 MB | 22 MB | 328 MB |
| JPEG 50M หมุนด้วย EXIF | 179 MB | 31 MB | 341 MB |
| PNG 50M | 306 MB | 59 MB | 367 MB |
| WEBP 50M | 704 MB | 204 MB | 510 MB |
| JPEG progressive 4:4:4 50M | 1,267 MB | ปฏิเสธ 400 (+1) | 314 MB |
| PNG interlaced 16-bit 50M | 2,042 MB | ปฏิเสธ 400 (+1) | 307 MB |
| JPEG progressive 4:4:4 16M | 506 MB | 100 MB | 411 MB |
| PNG interlaced 16-bit 16M | 794 MB | 146 MB | 456 MB |
| ผสม 4 ชนิดหนักสุดพร้อมกัน | — | **439 MB** | **750 MB** |
| WEBP 50M พร้อมกัน 8 | — | 215 MB | 523 MB |

- คอลัมน์ "ก่อนจำกัด" วัดรวมตัวส่งคำขอใน process เดียวกัน และใช้ภาพคนละชุด จึงเทียบได้คร่าวๆ
- `metadata()` ของ WEBP จอง memory เท่ารูปที่แตกแล้ว ถ้าอยู่นอกคิว 8 รูปพร้อมกัน = +763 MB จึงต้องอยู่ในคิวด้วย / WEBP ที่ใหญ่เกินเพดานถูกปฏิเสธ แต่บน macOS ใบที่สองขึ้นไปจองถึง +857 MB (16000 × 14000) ส่วน Linux แค่ +1 ถึง +13 MB
- ชุดผสมบน macOS เกิน 400 MB ทั้งที่ย่อทีละรูป เพราะระบบยังไม่เรียกคืนพื้นที่ของรูปก่อนหน้า (ส่งทีละรูปได้ค่าเท่ากัน และ 8 รูปก็ไม่โตต่อ)
- **Linux (container `node:24-slim` arm64, เรียก sharp ขั้นตอนเดียวกันโดยไม่มี api):** ผสม 8 รูปเพิ่มสูงสุด 177 MB / ชนิดเดียว 4 รูปสูงสุด 211 MB (progressive 16M) / ต้องวัดซ้ำบนเครื่องที่ deploy จริง
- **timeout ของ sharp ไม่ตัดกลางการแตก JPEG progressive** ตรวจหลังแตกเสร็จ: ไฟล์ 176 KB ที่ทำขึ้นให้มี 2,646 scan ใช้ 5 วินาทีแม้ตั้งเวลาไว้ 1 วินาที คิวไม่ค้างถาวร แต่คำขออื่นต้องรอ

### โครงสร้าง

- `apps/api/src/storage/` — `ReceiptStorage` (`put`, `createViewUrl`) ที่เดียวที่ import `@aws-sdk/*` / ESLint `no-restricted-imports` ห้ามไฟล์อื่น import
- `apps/api/src/receipt/` — controller, service, module, `receipt-image.ts` (magic bytes + sharp)
- `packages/shared/src/receipt.schema.ts` — schema, ขนาดสูงสุด, ชนิดไฟล์ / `date.ts` เพิ่มช่วงเวลาของวันไทย
- package ใหม่: `@aws-sdk/client-s3` และ `@aws-sdk/s3-request-presigner` 3.1195.0 (3.1196.0 เพิ่งออกไม่ถึง 1 วัน pnpm กันไว้), `sharp` 0.35.6 (เช็ค npm 23 Dec 2026) / multer 2.5.0 มากับ NestJS อยู่แล้ว

### env

`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `RECEIPT_DAILY_LIMIT` ใน `apps/api/.env.example` พร้อมคำอธิบาย ช่องของ R2 เว้นว่าง
- ค่าว่างนับว่าขาด / ขาดตัวใดตัวหนึ่ง = ปิดทั้งส่วน / ตอนเริ่ม log ครั้งเดียว: `R2 storage disabled, missing: R2_BUCKET`
- **test ล้างค่า `R2_*` ก่อนเปิดแอปเสมอ** เพราะ `ConfigModule` อ่าน `.env` เอง ไม่งั้นวันที่คุณใส่ key จริง test จะยิง bucket จริง

### R2 กับ AWS SDK (เช็คและทดลอง 23 Dec 2026)

- SDK ส่ง `x-amz-checksum-crc32` เองเป็นค่าเริ่มต้น ([AWS](https://docs.aws.amazon.com/sdkref/latest/guide/feature-dataintegrity.html)) ส่วน [ตารางของ R2](https://developers.cloudflare.com/r2/api/s3/api/) ระบุ CRC32 เฉพาะไฟล์แบบหลายส่วน ไม่ได้บอกว่า PutObject ปกติรับหรือไม่ และมี[รายงานว่าต้องปิดกับ presigned URL](https://community.fly.io/t/signaturedoesnotmatch-when-using-pre-signed-url-with-aws-sdk/23549)
- **ตั้ง `requestChecksumCalculation` และ `responseChecksumValidation` เป็น `WHEN_REQUIRED`** / ทดลองกับ server ในเครื่อง: header CRC32 หาย และ URL ไม่มี `x-amz-checksum-mode` / ต้องยืนยันกับ R2 จริง (ข้อ 8)
- `region: 'auto'`, endpoint `https://{accountId}.r2.cloudflarestorage.com` ([ตัวอย่าง](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/)) / R2 รองรับ `If-None-Match` / อ่านหลังเขียนเห็นทันที ([consistency](https://developers.cloudflare.com/r2/reference/consistency/))
- SDK ไม่หยุดรอเองถ้า R2 ค้าง ต้องส่ง `abortSignal` (ทดลองแล้วหยุดตามเวลา)
- sharp ที่ลงจาก npm อ่าน header ของ HEIC ได้แต่**แตกรูปไม่ได้** (ทดลองแล้ว) จึงต้องพึ่ง D4 / การแปลง HEIC ของ Safari มาจาก[รายงานใน WebKit](https://bugs.webkit.org/show_bug.cgi?id=303803) ไม่ใช่เอกสาร Apple ต้องลองบน iPhone จริง

## 5. ความปลอดภัย

- bucket private ไม่เปิด r2.dev และไม่ผูก custom domain / ค้นสลิปด้วย `userId` ก่อนออก URL ทุกครั้ง / อายุ 600 วินาที
- presigned URL ใช้ได้กับทุกคนที่มี URL จนหมดอายุ และยกเลิกก่อนไม่ได้ จึง: ไม่เก็บใน DB ไม่ log ไม่ใส่ใน URL ของหน้าเว็บ / แสดงด้วย `<img referrerPolicy="no-referrer">` ไม่ผ่าน `next/image` (server ของ Next จะ cache รูปสลิป)
- error จาก SDK ไม่ส่งต่อออกไป: log แค่ชื่อ error + HTTP status / test ตรวจว่า log ไม่มี key, secret หรือ `X-Amz-Signature`
- ตรวจ magic bytes ก่อนส่งให้ sharp ไฟล์ SVG / TIFF / HEIC จึงไม่ถึงตัวอ่านรูป
- ภาพใน test และ screenshot สร้างด้วยโค้ด เขียนว่า "สลิปตัวอย่าง" ไม่มีสลิปจริง

## 6. งานเรียงตามลำดับ (เขียน test ก่อน, commit แยก)

- [x] **Task 0 — เอกสาร:** spec v2.41 + changelog / กฎ id ของ Receipt ใน erd D1 + ตาราง Receipt, CLAUDE.md ข้อ 5, session-guide ข้อ 4, comment ใน `schema.prisma` (อนุญาตแล้ว ไม่มี migration)
- [x] **Task 1 — shared:** schema ของ Receipt, ช่วงเวลาของวันไทย
- [x] **Task 2 — env + storage:** env optional, `ReceiptStorage`, กฎ ESLint, ตัวปลอมใน `apps/api/test/support/`
- [x] **Task 3 — ตรวจรูป:** `receipt-image.ts` + วัด memory รูปใกล้ 50 ล้าน pixel พร้อมกัน 4 คำขอ (ทำหลัง Task 4 กับ endpoint จริง) เกิน 400 MB → เสนอวิธีจำกัด ยังไม่ทำ
- [x] **Task 4 — POST /receipts**
- [x] **Task 5 — รายการ / รายละเอียด / image-url / ลบ** + `receiptId` ใน Transaction (Q5)
- [ ] **Task 6 — หน้า `/slips`:** แทนหน้าชั่วคราว ครบ 4 frame + อัปโหลด + dialog ลองใหม่ (Q4)
- [ ] **Task 7 — หน้า `/slips/[id]`:** loading / error / ไม่พบ / รูปโหลดไม่ได้ (ยังลบได้) / URL หมดอายุแล้วขอใหม่
- [ ] **Task 8 — งานต่อเนื่อง:** widget D แตะแถวไป `/slips/[id]` (ตอนนี้ไป `/slips`) / "ดูทั้งหมด" และ badge ชี้ `/slips` อยู่แล้ว แค่ตรวจ / อัปโหลดและลบแล้ว badge กับ widget D โหลดใหม่ / ลบรายการแล้วรายการสลิปโหลดใหม่ / ลิงก์ "ดูสลิป" (Q5) / ลบ `ComingSoon` ถ้าไม่มีใครใช้แล้ว
- [ ] **Task 9 — ตรวจก่อนส่ง:** lint, typecheck, test, test:layout, build, format:check / checklist session-guide ข้อ 4 / ภาพเทียบ Stitch 360 px 4 frame + หน้าที่ไม่มี frame ใน `docs/screenshots/phase-5/` / security review โดย sub-agent ใหม่ แล้วยืนยันทุกข้อกับโค้ด
- [ ] **Task 10 — push + เปิด PR** ระบุ **"รอทดสอบ R2 จริง"** แล้วหยุด ไม่ merge

ภาพ 360 px ที่มีรูปสลิปจะใช้ api จำลองในเบราว์เซอร์ของ test เท่านั้น เพราะยังไม่มี R2

**ได้รับอนุญาตแล้ว (23 Dec 2026):** design-system ข้อ 1.5, 8.7 / session-guide ข้อ 6.4

## 7. Test

| กลุ่ม | กรณี |
|---|---|
| **ไฟล์** | PDF / SVG / HEIC เปลี่ยนนามสกุลเป็น .jpg → 400 / PNG ที่บอกว่าเป็น JPEG → เก็บเป็น .png / magic bytes ถูกแต่ไฟล์ขาดกลาง → 400 / 5 MB พอดีผ่าน เกิน 1 byte → 413 / PNG 12,000 × 12,000 (ไฟล์แค่ ~450 KB) → 400 / EXIF หมุน 90°: 400 × 200 ย่อแล้วเป็นแนวตั้ง ต้นฉบับไม่เปลี่ยน / ไม่ส่งไฟล์ → 400 |
| **ลิมิต** | 23:59 และ 00:00 เวลาไทยนับคนละวัน / 06:59 ไทยยังนับวันไทย ไม่ใช่ UTC / นับใบที่ลบแล้ว / ใบที่ 51 → 429 ไม่เรียก sharp และไม่เรียก R2 / ครบลิมิตแล้วส่ง id เดิมของใบที่มีอยู่ → ได้ใบเดิม / ของผู้ใช้อื่นไม่นับ / รอ lock ข้ามเที่ยงคืน |
| **พร้อมกัน** | มี 49 ใบ ส่งพร้อมกัน 5 → 1 สำเร็จ 4 ได้ 429 / id เดียวกัน 2 คำขอ → 1 ใบ นับ 1 / ระหว่างรอ R2 ผู้ใช้คนเดียวกันบันทึกรายการอื่นได้ทันที (พิสูจน์ว่าไม่ถือ lock) |
| **R2** | ล่ม / ค้างจน timeout / 403 → 503 ไม่มี Receipt ไม่นับ / 412 → สำเร็จ |
| **env ไม่ครบ** | ขาดทีละตัวและค่าว่าง → api เริ่มได้ endpoint อื่นปกติ อัปโหลด 503 / log มีชื่อตัวแปร ไม่มีค่า |
| **DB ล่มหลังอัปโหลด** | → 500 ไม่มี Receipt ไม่นับ log ตำแหน่งไฟล์ / ส่งซ้ำ id เดิม → สำเร็จ ใช้ไฟล์เดิม |
| **ผู้ใช้อื่น** | ดู / ขอ URL / ลบ ของคนอื่น → 404 ไม่มีการออก URL / POST ด้วย id ของคนอื่น → 404 / ADMIN → 403 / ไม่ login → 401 |
| **ลบ** | CONFIRMED → 409 / เปลี่ยนเป็น CONFIRMED ระหว่างที่คำขอลบรอ lock → 409 / ลบแล้วหายจากรายการ และขอ URL → 404 / ไม่เรียกลบไฟล์ |
| **ReceiptStorage** | SDK จริงกับ HTTP server ในเครื่อง: ไม่มี header CRC32, มี `If-None-Match`, URL อายุ 600 วินาที, หยุดตาม timeout |
| **เว็บ** | 4 state / ไฟล์เกิน 5 MB ไม่ส่ง / เน็ตหลุด / timeout / **500** → dialog "ลองใหม่" ใช้ id เดิมและรูปเดิม / 400, 413, 429, 503 → toast ไม่มี dialog / เลือกรูปใหม่ได้ id ใหม่ / กดซ้ำระหว่างอัปโหลดไม่ได้ / CONFIRMED ไม่มีปุ่มลบ / ไม่ล้นที่ 360 px |

## 8. รอ R2 จริง — checklist (ผู้ใช้ทำทีละข้อ)

**เตรียม**
- [ ] Cloudflare → R2 → สร้าง bucket แบบ Standard ไม่เลือก jurisdiction (EU / US ใช้ endpoint คนละแบบ) / ไม่เปิด Public Development URL และไม่ใส่ Custom Domain
- [ ] R2 → Manage API Tokens → สิทธิ์ **Object Read & Write** เฉพาะ bucket นี้ → จด Access Key ID และ Secret (แสดงครั้งเดียว)
- [ ] ใส่ `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` ใน `apps/api/.env` แล้วเปิด api ใหม่ → log ต้องไม่มี "R2 storage disabled"

**ทดสอบ (ใช้สลิปสมมติ)**
- [ ] อัปโหลดจากหน้า Slips → toast สำเร็จ และเห็นไฟล์ที่ `receipts/{userId}/{receiptId}.jpg` ใน dashboard ชนิดเป็น `image/jpeg`
- [ ] **checksum:** ข้อบนสำเร็จโดยไม่มี error `NotImplemented` หรือ `SignatureDoesNotMatch` ใน log / ดาวน์โหลดไฟล์จาก dashboard แล้ว `shasum -a 256` ตรงกับไฟล์ต้นฉบับ
- [ ] แตะแถว → เห็นรูปในหน้าสลิป
- [ ] copy URL ของรูป (DevTools → Network) เปิดในหน้าต่างส่วนตัว → เห็นรูป
- [ ] ผ่านไป 10 นาทีเปิด URL เดิม → ต้องไม่ได้ (403) / กลับไปที่แอปเปิดใหม่ → เห็นรูป
- [ ] ลบทุกอย่างหลัง `?` ใน URL แล้วเปิด → ต้องไม่ได้รูป
- [ ] **ไม่เขียนทับ** (จำลอง R2 สำเร็จแต่ DB ล้มเหลว — ส่ง id เดิม 2 ครั้งเฉยๆ พิสูจน์ไม่ได้ เพราะครั้งที่ 2 ตอบจาก DB ไม่ถึง R2) เตรียมรูปสมมติชนิดเดียวกัน 2 รูปที่ต่างกัน เช่น `a.jpg`, `b.jpg` แล้วรันที่ root ของ repo:
  1. สุ่ม id และเก็บไว้ในตัวแปร (ใช้ terminal เดิมจนจบ)
     ```bash
     RECEIPT_ID=$(pnpm --silent --filter @expense/api exec node -e "import('uuid').then(({ v7 }) => console.log(v7()))"); echo "$RECEIPT_ID"
     ```
  2. Swagger `http://localhost:4000/docs` → `POST /receipts` ใส่ `id` ข้างบน + `a.jpg` → 201
  3. ลบแถวนั้นออกจาก DB **ในเครื่อง** → ต้องขึ้น `DELETE 1`
     ```bash
     docker compose exec -T db psql -U expense -d expense -c "DELETE FROM \"Receipt\" WHERE id = '$RECEIPT_ID';"
     ```
  4. Swagger ส่ง `POST /receipts` อีกครั้งด้วย `id` เดิม แต่ใช้ `b.jpg` → ต้องได้ **201**
  5. ดาวน์โหลด `receipts/{userId}/{RECEIPT_ID}.jpg` จาก dashboard ของ R2 แล้วเทียบ → hash ต้องตรงกับ **`a.jpg`** และใน bucket มีไฟล์ของ id นี้ไฟล์เดียว
     ```bash
     shasum -a 256 a.jpg b.jpg ~/Downloads/$RECEIPT_ID.jpg
     ```
- [ ] แก้ secret ให้ผิด 1 ตัว เปิด api ใหม่ → อัปโหลดได้ toast "ที่เก็บรูปใช้งานไม่ได้ชั่วคราว" / หน้าอื่นปกติ / log ไม่มีค่า secret → แก้กลับ
- [ ] ลบสลิป → หายจากแอป แต่ไฟล์ยังอยู่ใน bucket (ตาม spec ข้อ 7)
- [ ] **iPhone จริง:** ถ่ายใหม่ 1 รูป และเลือก HEIC จากคลัง 1 รูป → อัปโหลดได้และไม่ตะแคง / จดของแต่ละรูป: เกิน 5 MB ไหม, **Safari แปลงให้กี่ pixel**, **โดนปฏิเสธไหม** (ถ้า Safari แปลงเป็น progressive รูปเกิน 16 ล้าน pixel จะได้ "รูปมีขนาดกว้างยาวเกินไป") / ดูจากไฟล์ที่ดาวน์โหลดจาก dashboard ของ R2 ส่วนรูปที่โดนปฏิเสธไม่อยู่ใน R2 ให้จดขนาดจากแอป Photos แทน
     ```bash
     sips -g pixelWidth -g pixelHeight ~/Downloads/<receiptId>.jpg; file ~/Downloads/<receiptId>.jpg   # file บอก baseline หรือ progressive
     ```

ครบทุกข้อแล้วค่อย merge PR และติ๊ก Phase 5 ใน spec ข้อ 13

## 9. จดไว้ให้ Phase 6

- สลิป `UPLOADED` ที่ค้างจาก Phase 5 หรือค้างเพราะ api ปิดก่อนส่ง AI: เริ่มอ่านเมื่อไหร่
- เปลี่ยนป้าย Q1 กลับ / หลังอัปโหลดไปหน้า Confirm Slip เลยหรืออยู่หน้ารายการ
- ย่อรูปในเว็บก่อนส่งไหม ใช้ผล iPhone จากข้อ 8
