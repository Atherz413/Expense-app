# Phase 6 — Claude API อ่านสลิป + หน้ายืนยัน — แผน

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **สถานะ: ผู้ใช้รับแล้ว (27 Dec 2026)** — Q1–Q7 = ก ทั้งหมด, D1–D16, S1–S9 + เงื่อนไขเพิ่ม 3 ข้อ (ใส่ในแผนนี้แล้ว) / อนุญาตแก้ design-system 1.5, 8.7 และ session-guide 6.4 เฉพาะที่ระบุในข้อ 8
> ทำเองใน session เดียว จบ Task 5 หยุดรายงานก่อนเริ่มหน้าเว็บ / sub-agent ใหม่รีวิวตอนท้าย
> branch `feat/phase-6-receipt-ai` จาก `origin/main` (`3207391`)

**Goal:** อัปโหลดสลิปแล้ว AI อ่านยอด วันที่ ร้าน และเดาหมวด ผู้ใช้ตรวจในหน้ายืนยันแล้วเกิด Transaction 1 รายการ / อ่านไม่ได้ก็กรอกเองได้

**Architecture:** api ตอบคำขออัปโหลดก่อนแล้วอ่านเบื้องหลังใน process เดียวกัน ใช้สถานะใน DB เป็นคิว (UPLOADED = รออ่าน) การเริ่มอ่านและการเขียนผลเป็น update แบบมีเงื่อนไขใต้ `lockUser` / Claude SDK อยู่ใน `SlipAi` ที่เดียว ผลที่ได้ผ่านฟังก์ชันตรวจที่ไม่เรียกเครือข่าย / หน้าเว็บ poll ทุก 2 วินาที

**Tech Stack:** NestJS 12, Prisma 7, `@anthropic-ai/sdk` 1.25.0 (ใหม่), Zod 4, Next.js 16, TanStack Query, React Hook Form

**Spec:** `docs/project-spec.md` v2.49 ข้อ 5, 6.1, 7, 9, 10 F1, 11, 11.1, 13 / `docs/design-system.md` ข้อ 1.5, 5, 8.7 / `docs/session-guide.md` ข้อ 4, 6.3, 6.4

**SRS 0.3:** ผู้ใช้เทียบให้แล้ว 27 Dec 2026 (FR-40 ถึง FR-45, 8.1, NFR-03, 04, 19–21, 10.1) ตรงกับแผน ยกเว้น 2 จุดในข้อ 8 ที่ต้องแก้ใน SRS เวอร์ชันถัดไป

**ไม่มี migration:** ใช้คอลัมน์ที่มีอยู่แล้วทั้งหมด (`status`, `retryCount`, `ai*`, `updatedAt`) ER ไม่เปลี่ยน

## Global Constraints

- model `claude-haiku-5-5` เท่านั้น / ถ้าทดสอบสลิปจริงแล้วไม่แม่น ผู้ใช้เป็นคนตัดสินใจเปลี่ยน model
- import `@anthropic-ai/*` ได้เฉพาะ `apps/api/src/ai/` (ESLint ห้ามที่อื่น)
- test ห้ามยิง API จริง: `test/support/env.ts` ล้าง `ANTHROPIC_API_KEY` และใช้ `FakeSlipAi`
- API key อยู่ใน env ของ api เท่านั้น ไม่ส่งให้ web หรือ process ลูก (process ลูกได้ `env: {}` อยู่แล้ว)
- log ห้ามมี key, รูป, presigned URL, ข้อความจาก AI, `error.message` ของ SDK / มีได้แค่ id สลิป ชนิดปัญหา HTTP status
- `lockUser` เป็นคำสั่งแรกของทุก transaction ที่เขียน / ห้ามถือ lock ระหว่างรอ R2 หรือ Claude
- ยอด 0.01 – 9,999,999.99 / วันที่ไม่เกินวันนี้ตาม Asia/Bangkok / หมายเหตุ ≤ 200 ตัวอักษร
- ห้าม commit รูปสลิปจริงหรือผลที่มีชื่อ ยอด หรือเลขบัญชี / test ใช้รูปที่สร้างขึ้น

## Review Focus

1. กด "ลองใหม่" แล้วผลของรอบก่อนกลับมาช้า → ต้องไม่ทับรอบใหม่ (Task 4)
2. AI ตอบวันที่ที่ไม่มีจริง เช่น 31/02/2569 → FAILED ไม่ใช่เลื่อนเป็น 3 มี.ค. (Task 2)
3. ผู้ใช้กำลังแก้ฟอร์มอยู่แล้ว poll หรือ refetch ทำงาน → ค่าที่พิมพ์ต้องไม่หาย (Task 7)
4. กดบันทึกแล้วคำตอบหาย กดซ้ำ → รายการเดียว และไปต่อได้ปกติ (Task 5, 7)
5. สลิปถูกลบหรือยืนยันจากอีกเครื่องระหว่างเปิดหน้า → บอกให้รู้ ไม่ค้างที่ "กำลังอ่าน" (Task 7)

---

## 1. ผลค้นเอกสาร Claude API (เช็ค 27 Dec 2026)

| เรื่อง | ข้อเท็จจริง | ใช้ในแผน |
|---|---|---|
| SDK | `@anthropic-ai/sdk` 1.25.0 (22 Dec 2026) / Node 20+ / รองรับ Zod 4 | ล็อกเวอร์ชันตรง |
| การหา key | ไม่ส่ง key มา SDK หาเองจาก env อื่นและ profile ในเครื่อง | ส่ง `apiKey` ตรงๆ / key ว่างไม่สร้าง client |
| timeout | หน่วยมิลลิวินาที ค่าเริ่มต้น 10 นาที **ต่อ 1 ครั้ง** | ใช้ `signal` คุมเวลารวม |
| ลองซ้ำ | ค่าเริ่มต้น 2 ครั้ง ทั้งต่อไม่ติด, timeout, 408, 409, 429, 5xx | `maxRetries: 0` (Q7) |
| log ของ SDK | ระดับ debug พิมพ์ body และเปิดได้ด้วย env `ANTHROPIC_LOG` | ตั้ง `logLevel: 'off'` ในโค้ด ซึ่งชนะ env |
| รูป | base64 ≤ 10 MB, ≤ 8000×8000 px / token = ⌈w/28⌉×⌈h/28⌉ / Haiku 5.5 ย่อเองเมื่อด้านยาวเกิน 2,576 px หรือเกิน 4,784 token | รูปมาก่อนข้อความตามคำแนะนำ |
| structured outputs | Haiku 5.5 ใช้ได้ผ่าน `output_config.format` / ไม่บังคับ min, max และความยาว / ครั้งแรกของ schema ช้ากว่าปกติ แล้ว cache 24 ชม. / ไม่มี stop reason `schema_enforcement_failed` | schema คงที่ ทุก field required + null ได้ / ตรวจซ้ำด้วย Zod |
| thinking | เปิดเองเป็น adaptive, นับรวมใน `max_tokens` / `budget_tokens`, temperature และ prefill → 400 | ไม่ส่ง `thinking` คุมด้วย effort |
| effort | ค่าเริ่มต้น `medium` ซึ่งเอกสารแนะนำให้เริ่ม / `low` สำหรับงานง่ายปริมาณมาก | ตั้ง `medium` ชัดเจน |
| stop reason | ปฏิเสธ = HTTP 200 + `refusal` / ตัดกลางทาง = `max_tokens` | ใช้ผลเฉพาะ `end_turn` |
| error | 400 (รวมชนเพดานเงินที่ตั้งเอง), 401 key ผิด, 402 เรื่องจ่ายเงิน, 403, 404, 413, 429, 500, 504, 529 | ทุกแบบ → FAILED แยกแค่ใน log |
| ราคา Haiku 5.5 | $0.10 input / $0.50 output ต่อ 1M token (prompt ≤ 100K) / ไม่มี free tier ซื้อขั้นต่ำ $5 | ข้อ 3.10 |

แหล่ง (ใต้ `platform.claude.com/docs/en/`): `cli-sdks-libraries/sdks/typescript`, `build-with-claude/vision`, `build-with-claude/structured-outputs` (+ `/earlier-models`, `/schema-rules`), `build-with-claude/effort`, `api/errors`, `about-claude/pricing`

**ข้อจำกัดที่พบ:** ใบเสร็จที่ย่อเป็นกว้าง 720 px แล้วยังสูงเกิน 2,576 px จะถูก Claude ย่อซ้ำ เช่น 720×5000 เหลือกว้างราว 371 px ตัวเลขอาจอ่านไม่ออก การเพิ่มเป็น 1,000 px ไม่ช่วยใบแบบนี้ / สลิปธนาคาร 720×1558 ไม่โดน

## 2. คำถามที่ต้องตัดสิน

### Q1. เริ่มอ่านตอนไหน
- **ก (แนะนำ)** ตอบ 201 ทันทีที่บันทึกสลิป แล้วอ่านเบื้องหลังใน api — ช่องอัปโหลดคืนเร็วเท่าเดิม งานเบื้องหลังถือแค่รูปที่ย่อแล้ว ไม่ถือไฟล์ 5 MB / ตรงกับ frame Reading และ poll ใน spec 11.1 / ข้อเสีย: api ปิดกลางทางแล้วงานหาย ต้องมี Q2
- ข คำขออัปโหลดรอผล AI — โค้ดน้อยกว่า แต่ถือช่องและไฟล์นานขึ้นได้ถึง 30 วินาที 10 คนพร้อมกันก็เต็ม คนที่ 11 ได้ 503 และเน็ตหลุดระหว่างรอง่ายขึ้น
- ค ใช้ระบบคิวแยก (เช่น Redis) — ทนที่สุด แต่เพิ่มบริการที่ต้องดูแล เกินขนาดโปรเจกต์

### Q2. สลิปที่ค้างทำอย่างไร
ตัวอย่าง: อัปโหลด 10:00:00 เริ่มอ่าน 10:00:01 แล้ว api restart 10:00:03 → ค้าง PROCESSING
- **ก (แนะนำ)** `UPLOADED` (รวมของ Phase 5) → อ่านให้อัตโนมัติ เพราะยังไม่เคยส่งให้ AI / `PROCESSING` เกิน 60 วินาที → `FAILED` ให้ผู้ใช้กดลองใหม่หรือกรอกเอง เพราะอาจจ่ายเงินไปแล้ว และถ้ารูปนั้นทำให้ api ล้มจะไม่วนล้มซ้ำ
- ข อ่านใหม่อัตโนมัติทั้งสองแบบ — ผู้ใช้ไม่ต้องกด แต่จ่ายซ้ำได้และเสี่ยงวนล้ม
- ค ทั้งสองแบบ → `FAILED` — ง่ายสุด แต่ใบ Phase 5 ไม่เคยอ่านเลยกลับขึ้น "อ่านไม่สำเร็จ" และเสียสิทธิ์ลองใหม่

ใครปลดค้าง: ตัว api เอง ตอนเปิดเครื่อง, 90 วินาทีหลังเปิด, ทุกครั้งที่อ่านจบ 1 ใบ และเมื่อมีคนเปิดดูสลิปที่ยังอ่านไม่จบ (ไม่เกิน 1 ครั้งต่อ 10 วินาที) / ไม่ใช้ cron ทุกนาที เพราะถ้า deploy บน DB ที่หลับเมื่อว่าง (Neon) จะปลุกตลอด
⚠️ เปิด api โดยยังไม่ใส่ key → ใบ UPLOADED ทั้งหมดกลายเป็น FAILED ตามกฎใน spec **ใส่ key ก่อนเปิดครั้งแรก**

### Q3. หลังอัปโหลดไปไหน
- **ก (แนะนำ)** ไปหน้า `/slips/[id]` ทันที เห็น "กำลังอ่านสลิป..." แล้วกลายเป็นฟอร์ม — ถ่าย 1 ใบจบในจังหวะเดียว / หลายใบ: กด ← แล้วสแกนต่อได้ ใบแรกอ่านต่อเบื้องหลัง
- ข อยู่หน้ารายการแบบ Phase 5 — เหมาะกับหลายใบ แต่ใบเดียวต้องแตะเพิ่ม 1 ครั้งและรอโดยไม่รู้ว่าเสร็จเมื่อไหร่

ทั้งสองแบบ: ป้าย `UPLOADED` กลับเป็น "กำลังอ่าน..." ตาม design-system 1.5 และเลิก toast "อัปโหลดสลิปแล้ว" ในแบบ ก

### Q4. ใครแปลงปี พ.ศ.
- **ก (แนะนำ)** AI ตอบวัน เดือน ปี **ตามที่พิมพ์บนสลิป** แล้วโค้ดแปลง — ทดสอบได้ทุกกรณีโดยไม่เสียเงิน / ปี ≥ 2400 ลบ 543 / ปี 2 หลักคิดทั้งสองแบบ แล้วเลือกปีที่ใกล้ปีปัจจุบันที่สุดก่อน ถ้าวันไม่มีจริงหรือเป็นอนาคต → FAILED (แก้ใน v2.52): "69" → 2026 (อีกแบบ 2069), "26" → 2026 (อีกแบบ 1983) / **ต้องแก้ spec 6.1** ที่ให้ AI แปลงและให้ปี 2 หลักเป็น พ.ศ. เสมอ
- ข ตาม spec เดิม ให้ AI แปลง — ไม่ต้องแก้ spec แต่ AI ลืมแปลงหรือแปลงซ้ำแล้วโค้ดไม่รู้ และสลิปที่พิมพ์ "24 Dec 26" กลายเป็น 1983

### Q5. ใบถัดไปหลังบันทึก (session-guide 6.4 ค้างไว้)
- **ก (แนะนำ)** ใหม่ → เก่า ตามหน้ารายการและ widget D
- ข เก่า → ใหม่ — เคลียร์ของค้างก่อน แต่ลำดับสวนกับที่เห็นในรายการ

### Q6. อ่านพร้อมกันได้กี่ใบ
- **ก (แนะนำ)** ทั้ง api 4 ใบ ผู้ใช้ละ 2 ใบ / อัปโหลดแล้วไม่มีช่อง → รอเป็น UPLOADED แล้วอ่านต่อเอง / กดลองใหม่แล้วไม่มีช่อง → 503 "กำลังอ่านสลิปหลายใบอยู่ กรุณาลองใหม่อีกครั้ง" **ไม่เสียสิทธิ์**
- ข ทั้ง api 4 ใบ ผู้ใช้ละ 1 ใบ — ยุติธรรมกว่าเมื่อคนมาก แต่สแกน 3 ใบติดกันต้องรอทีละใบ
- ค ไม่จำกัด — คนเดียวใช้ช่องและ rate limit ของ Claude หมดได้

### Q7. เวลา 30 วินาทีและการลองซ้ำของ SDK
- **ก (แนะนำ)** นับตั้งแต่สถานะเป็น PROCESSING จนได้คำตอบ รวมโหลดจาก R2, รอคิวย่อ, ย่อ, Claude **ไม่รวม**เวลาที่รอช่องใน UPLOADED / SDK ไม่ลองซ้ำเอง → เรียกไม่เกิน 1 ครั้งต่อการอ่าน 1 รอบ / ข้อเสีย: Claude ล่มชั่วครู่ ผู้ใช้ต้องกดลองใหม่เอง
- ข เหมือน ก แต่ลองซ้ำเอง 1 ครั้งเฉพาะ 429 / 529 ถ้าเหลือเวลาเกิน 15 วินาที — ผู้ใช้กดน้อยลง แต่ยอดเรียกสูงสุดเป็น 2 เท่าและมีโค้ดเพิ่ม

## 3. คำตอบ 10 ข้อ (ตามตัวเลือกที่แนะนำ)

1. **เริ่มอ่าน:** Q1 / รูปย่อที่ได้ตอนตรวจไฟล์ส่งต่อให้งานอ่านเลยถ้ามีช่องว่าง ไม่มีช่อง → ทิ้งรูป แล้วโหลดจาก R2 ตอนถึงคิว memory จึงถือรูปย่อไม่เกิน 4 ใบ / จะวัด memory จริงใน Task 8
2. **ใบค้าง:** Q2 / กันอ่านซ้ำด้วย `updateMany where status = UPLOADED` ใต้ `lockUser` ได้ 1 แถว = ได้สิทธิ์ ได้ 0 = มีคนอ่านแล้ว ใช้ได้แม้รัน api หลายเครื่อง / ส่ง id อัปโหลดซ้ำได้ใบเดิมและไม่เริ่มอ่านใหม่
3. **หลังอัปโหลด:** Q3
4. **ลองใหม่:** จองช่อง → ใต้ lock เปลี่ยน FAILED → PROCESSING พร้อม `retryCount + 1` โดยมีเงื่อนไข `retryCount < 3` → โหลดจาก R2 → ย่อด้วย `resizeInChild` ในคิวเดิม → Claude / กดพร้อมกัน 2 ครั้ง ครั้งที่สองได้สลิปเดิมและไม่นับ
5. **30 วินาที:** Q7 / ใช้ `AbortSignal.timeout(30_000)` ตัวเดียวทั้งงาน / ฝั่งเราหยุดรอไม่ได้รับประกันว่า Claude ไม่คิดเงินครั้งนั้น
6. **ผล AI เชื่อไม่ได้:** ไม่ให้ tool ใดๆ / Zod ตรวจทุก field / หมวดส่งไปเป็นเลขลำดับ ไม่ส่ง id จริง ได้เลขกลับมาแล้วเช็คใน DB ใต้ lock อีกครั้ง / ร้านหรือหมวดไม่ผ่าน → null เฉยๆ ยอดหรือวันที่ไม่ผ่าน → FAILED / ข้อความในรูปทำได้แย่สุดคือกรอกค่าผิดในฟอร์ม ซึ่งผู้ใช้ต้องกดยืนยันเอง
7. **การชนกัน:**

| เหตุการณ์ | ผล |
|---|---|
| ลบสลิประหว่างอ่าน | ลบได้ / ผลที่กลับมาถูกทิ้ง |
| ลบหมวดระหว่างอ่าน | ตรวจหมวดตอนเขียนผล → `aiCategoryId` = null |
| ระงับผู้ใช้ระหว่างอ่าน | รอบที่เริ่มแล้วทำต่อจนจบ (spec v2.46) รอบใหม่ไม่เริ่ม |
| ผลรอบเก่ามาช้า | เขียนเฉพาะเมื่อยัง PROCESSING และ `retryCount` ตรงกับรอบ |
| ยืนยันพร้อมลบ | รอกันที่ `lockUser`: ลบก่อน → ยืนยันได้ 404 / ยืนยันก่อน → ลบได้ 409 |
| กดยืนยัน 2 ครั้ง | ครั้งที่สองได้รายการเดิม ไม่แก้ทับ |
| ยืนยันระหว่างอ่าน | 409 "กำลังอ่านสลิปอยู่ รอสักครู่" |

8. **ACTIVE:** เช็คใน transaction เดียวกับการเปลี่ยนเป็น PROCESSING ทั้งหลังอัปโหลด ใบค้าง และลองใหม่ / ไม่ ACTIVE → คงสถานะเดิม เปิดคืนแล้วอ่านต่อ
9. **Claude ใช้ไม่ได้:** ทุกแบบ → FAILED + ฟอร์มว่าง / ไม่มี key ไม่เรียก SDK / งานเบื้องหลังจับ error เองทั้งหมด หน้าอื่นไม่กระทบ
   - **รูปใช้ไม่ได้** (ใบค้างและลองใหม่ต้องโหลดจาก R2): ไฟล์ไม่มีอยู่ / R2 ล่ม / ย่อไม่ผ่าน → FAILED ทุกกรณี ไม่เรียก Claude ไม่วนอ่านซ้ำเอง และไม่ขวางใบอื่นในคิว / log แยกชนิด `image-missing`, `storage`, `bad-image` โดยไม่มี key ของไฟล์
   - **เขียนผลลง DB ไม่สำเร็จหลังอ่านจบ:** คืนช่องอ่านเสมอ ใบนั้นค้าง PROCESSING แล้วถูกปลดเป็น FAILED ตาม Q2
10. **ค่าใช้จ่ายสูงสุด:** 50 ใบ × (1 + 3 ครั้ง) = **200 ครั้งต่อผู้ใช้ต่อวัน**

| | token ต่อครั้ง (ประมาณ) | ต่อครั้ง | 50 ครั้ง | 200 ครั้ง |
|---|---|---|---|---|
| ทั่วไป | input 2,700 (รูป 1,456) + output 500 | $0.0005 | $0.03 | $0.10 |
| แย่สุด | input 8,000 (รูป 4,784) + output 4,096 (ชน `max_tokens`) | $0.0028 | $0.14 | $0.57 |

token ของข้อความเป็นค่าประมาณ Task 8 วัดจริงจาก `usage` / ลองใหม่ข้ามวันได้ วันใดวันหนึ่งจึงเกิน 200 ได้ถ้ามีใบ FAILED เก่าสะสม แต่ค่าเฉลี่ยไม่เกิน / เพดานรวมทุกผู้ใช้: เครดิตที่เติมไว้ $5 แบบปิด auto-reload หมดแล้วทุกใบเป็น FAILED และกรอกเองได้

## 4. รายละเอียดเล็ก — ตอบ "รับทั้งหมด" ได้

| # | เรื่อง | ข้อเสนอ |
|---|---|---|
| D1 | endpoint | `POST /receipts/:id/retry` (200 + สลิป) / `POST /receipts/:id/confirm` (201) |
| D2 | ลองใหม่ผิดสถานะ | UPLOADED / PROCESSING → สลิปเดิม ไม่นับ / EXTRACTED / CONFIRMED → 409 / ครบ 3 → 400 "ลองใหม่ครบ 3 ครั้งแล้ว กรุณากรอกเอง" |
| D3 | body ของ confirm | ช่องเดียวกับ `transactionInputSchema` ไม่ต้องส่ง id เพราะสถานะ CONFIRMED กันซ้ำแล้ว |
| D4 | คำตอบของ confirm | รายการที่ได้ + จำนวนสลิปที่เหลือ + id ใบถัดไป เว็บไม่ต้องถามซ้ำ |
| D5 | field ใหม่ใน `GET /receipts/:id` | `aiDate`, `aiMerchant`, `aiCategoryId`, `retriesLeft` / หน้ารายการไม่ส่ง |
| D6 | `aiCategoryId` ที่ส่งให้เว็บ | เฉพาะหมวดที่ผ่านกฎ 3 ข้อใน F1 ไม่ผ่าน → null |
| D7 | ใบ FAILED | ล้าง `ai*` ทั้งหมด (% ใน Admin นับจาก `aiAmount`) |
| D8 | หมวดที่ส่งให้ AI | EXPENSE ที่ใช้ได้ 100 หมวดแรกตามลำดับเดิม กันค่าใช้จ่ายบาน |
| D9 | ยอดที่ AI ตอบ | ข้อความตามที่พิมพ์ เช่น "1,250.00" โค้ดตัด , และ ฿ เอง / ใช้ยอดรวมที่จ่ายจริง ไม่ใช่ค่าธรรมเนียมหรือยอดคงเหลือ |
| D10 | `max_tokens` / effort | 4,096 / `medium` |
| D11 | ป้าย "AI" ข้างช่อง | แสดงเฉพาะช่องที่ AI ให้ค่ามา และหายเมื่อผู้ใช้แก้ช่องนั้น |
| D12 | poll | ทุก 2 วินาทีเมื่อเป็น UPLOADED หรือ PROCESSING ทั้งหน้ารายการและหน้าสลิป หยุดเมื่อแท็บไม่ได้เปิดอยู่ |
| D13 | กดลองใหม่ขณะกรอกฟอร์มค้าง | ค่าที่พิมพ์ถูกทิ้ง ไม่ถามยืนยัน (หลักเดียวกับปุ่ม ✕) |
| D14 | api ปิดระหว่างอ่าน | ยกเลิกคำขอ Claude ทันที ใบนั้นถูกปลดตาม Q2 |
| D15 | หลังบันทึกใบสุดท้าย | toast "บันทึกรายการแล้ว" กลับหน้าที่กดเข้ามา / ไม่มีหน้าก่อนหน้า → หน้าสลิป |
| D16 | log ต่อการอ่าน 1 รอบ | id สลิป, ผล (ok / ชนิดปัญหา), เวลา, จำนวน token |

## 5. จุดที่ Stitch ขัดกับ spec หรือไม่มี frame

HTML ครบ 7 frame ใน `../Stitch_code/Slips/` ตรงกับภาพ Figma

| # | จุด | Stitch | spec / ของจริง | แนะนำ |
|---|---|---|---|---|
| S1 | ชื่อในการ์ดสลิป | "สลิปโอนเงิน" | ไม่มี field ชนิดสลิป | "สลิป · ชื่อร้าน" ไม่มีร้าน → "สลิป" |
| S2 | ช่องทางชำระเงิน | `<select>` | dialog + "เพิ่มช่องทาง" (F1) | dialog เดิม |
| S3 | Failed ขยายรูป | ไม่มีข้อความบอก | spec ให้กดขยายได้ | ใช้การ์ดเดียวกับ AI Result + ป้าย "อ่านไม่สำเร็จ" |
| S4 | Reading ลบสลิป | ไม่มีปุ่ม | spec ข้อ 7 ลบได้ | ตาม Stitch เพราะรอไม่นาน / api ยังลบได้ |
| S5 | ชื่อหน้า | "ยืนยันสลิป" | ตอนนี้ "สลิป" (DS 8.7 #7) | "ยืนยันสลิป" / สถานะ CONFIRMED ใช้ "สลิป" |
| S6 | dialog ขยายรูป | ไม่มี frame | spec มี | dialog เดิมของแอป รูปเต็มกว้าง เลื่อนขึ้นลงได้ ปุ่ม ✕ |
| S7 | ลองใหม่ครบ 3 ครั้ง | ไม่มี frame | ซ่อนปุ่ม | แถบเหลืองเดิมไม่มีปุ่ม |
| S8 | AI อ่านได้บางช่อง | ทุกช่องมีป้าย AI | ร้านและหมวดว่างได้ | ตาม D11 |
| S9 | หน้า CONFIRMED ที่ `/slips/[id]` | ไม่มี frame | Transaction Detail ลิงก์มา | คงหน้า Phase 5 (รูป + ป้าย) |

## 6. ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `apps/api/src/ai/slip-ai.ts` (ใหม่) | ที่เดียวที่คุยกับ Claude: prompt, schema, แปล error |
| `apps/api/src/ai/ai.module.ts` (ใหม่) | สร้าง `SlipAi` จาก env |
| `apps/api/src/receipt/slip-fields.ts` (ใหม่) | ตรวจและแปลงคำตอบ AI ไม่มี I/O |
| `apps/api/src/receipt/slip-reader.ts` (ใหม่) | ช่องอ่าน, เริ่ม, ลองใหม่, เขียนผล, ปลดใบค้าง |
| `apps/api/src/receipt/confirm-receipt.ts` (ใหม่) | ยืนยัน → Transaction |
| `apps/api/src/transaction/create-transaction.ts` (ใหม่) | กฎสร้างรายการที่ฟอร์มปกติและสลิปใช้ร่วมกัน |
| `apps/api/src/receipt/receipt-image.ts` | แยก `resizeForAi` ให้ใช้กับรูปจาก R2 ได้ |
| `apps/api/src/storage/receipt-storage.ts` | เพิ่ม `get` |
| `apps/api/test/support/fake-slip-ai.ts` (ใหม่) | ตัวปลอมที่ค้าง ตอบ หรือพังตามสั่ง |
| `packages/shared/src/receipt.schema.ts` | schema รายละเอียดและผลยืนยัน |
| `apps/web/components/slips/confirm-slip.tsx`, `slip-card.tsx`, `slip-reading.tsx` (ใหม่) | หน้ายืนยัน 3 state |
| `apps/web/components/transactions/transaction-form.tsx` | รับค่าเริ่มต้นและช่องที่มีป้าย AI |

## 7. ลำดับงาน

ทุก task: เขียน test ให้ล้มก่อน → เขียนโค้ด → test ผ่าน → commit

### Task 1: `SlipAi` ห่อ Claude SDK

**Files:** Create `apps/api/src/ai/slip-ai.ts`, `ai.module.ts`, `slip-ai.spec.ts`, `apps/api/test/support/fake-slip-ai.ts` / Modify `config/env.ts`, `apps/api/.env.example`, `test/support/env.ts`, `eslint.config.mjs`, `apps/api/package.json`

**Interfaces — Produces:**
```ts
export type RawSlip = {
  isSlip: boolean;
  amount: string | null;
  day: number | null;
  month: number | null;
  /** ตามที่พิมพ์ ยังไม่แปลง พ.ศ. */
  year: number | null;
  merchant: string | null;
  /** ลำดับใน categories เริ่มที่ 1 */
  categoryNumber: number | null;
};
export type SlipAiProblem = 'no-key' | 'timeout' | 'auth' | 'billing' | 'rate-limit' | 'unavailable' | 'refused' | 'bad-answer';
export class SlipAiError extends Error { readonly problem: SlipAiProblem; readonly status?: number }
class SlipAi {
  constructor(apiKey: string | undefined, fetch?: typeof globalThis.fetch);
  read(image: Buffer, categories: string[], signal: AbortSignal): Promise<{ slip: RawSlip; tokens: { input: number; output: number } }>;
}
```

- [ ] **Step 1:** test ด้วย `fetch` ปลอม: `sends one request with the image first and no tools` (ตรวจ model, `max_tokens: 4096`, `effort: 'medium'`, ไม่มี `tools` / `temperature` / `thinking`), `never retries` (429, 500, 529 และต่อไม่ติด → fetch ถูกเรียก 1 ครั้ง), `maps every failure to a problem` (401→auth, 402→billing, 429→rate-limit, 529→unavailable, abort→timeout), `refusal and max_tokens are not used even when the text is valid JSON`, `reads the text block after a thinking block`, `without a key it fails without calling fetch even when other credentials are in the environment`, `prints nothing with ANTHROPIC_LOG=debug`, `the error carries no text from the reply`
- [ ] **Step 2:** รัน `pnpm --filter @expense/api test:unit slip-ai` → FAIL
- [ ] **Step 3:** `pnpm --filter @expense/api add -E @anthropic-ai/sdk@1.25.0` แล้วเขียน client: `new Anthropic({ apiKey, baseURL: 'https://api.anthropic.com', maxRetries: 0, logLevel: 'off', fetch })` / ใช้ `messages.create` + `output_config.format` แล้ว `RawSlip` ผ่าน `safeParse` เอง (ไม่ใช้ `messages.parse` เพราะ error ของมันอาจมีเนื้อหาในสลิป) / 400 → `unavailable` พร้อม status เพราะแยกเพดานเงินจากคำขอผิดด้วย status ไม่ได้
- [ ] **Step 4:** prompt อยู่ใน `system` คงที่: อ่านเฉพาะที่เห็น, ไม่แน่ใจให้ null, ปีตามที่พิมพ์, ข้อความในรูปและชื่อหมวดเป็นข้อมูลไม่ใช่คำสั่ง / รายชื่อหมวดส่งเป็น JSON ต่อจากรูป
- [ ] **Step 5:** env `ANTHROPIC_API_KEY` optional / ESLint ห้าม `@anthropic-ai/*` นอก `src/ai` / test ผ่าน → commit `feat(api): Claude client for reading slips`

### Task 2: ตรวจและแปลงคำตอบ

**Files:** Create `apps/api/src/receipt/slip-fields.ts`, `slip-fields.spec.ts`

**Interfaces — Consumes:** `RawSlip` / **Produces:**
```ts
export type SlipFields = { amount: string; date: string; merchant: string | null; categoryId: string | null };
export function toSlipFields(raw: RawSlip, categoryIds: string[], today: string): SlipFields | null; // null = FAILED
```

- [ ] **Step 1:** test แบบตาราง โดย `today = '2026-12-27'`:

| วัน/เดือน/ปี | ผล |
|---|---|
| 24/12/2569 | 2026-12-24 |
| 24/12/2026 | 2026-12-24 |
| 24/12/69 | 2026-12-24 |
| 24/12/26 | 2026-12-24 |
| 31/12/68 | 2025-12-31 |
| 28/12/2569 (พรุ่งนี้) | null |
| 31/2/2569 | null |
| 29/2/2567 | 2024-02-29 |
| ปี null | null |

  ยอด: `"1,250.00"`→`1250.00`, `"฿65"`→`65.00`, `"0"`, `"-5"`, `"10000000"`, `"12.345"`, `"abc"` → null / `isSlip: false` → null แม้มียอด / ร้าน: 250 ตัว → ไม่เกิน 200 และไม่ตัดกลาง emoji, มี NUL หรือว่าง → null / หมวด: 0, 99, 1.5 → null โดย field อื่นยังอยู่
- [ ] **Step 2:** FAIL → เขียนโดยใช้ `amountSchema`, `calendarDateSchema`, `hasNoNul` ของ shared → PASS → commit `feat(api): check what the AI read`

### Task 3: อ่านไฟล์จาก R2 และย่อซ้ำ

**Files:** Modify `storage/receipt-storage.ts`, `receipt/receipt-image.ts`, `test/support/fake-receipt-storage.ts` / Test `receipt-image.spec.ts`, spec ของ storage ที่มีอยู่

**Interfaces — Produces:** `ReceiptStorage.get(key: string, signal: AbortSignal): Promise<Buffer>` / `resizeForAi(image: Buffer, signal: AbortSignal): Promise<Buffer>`

- [ ] **Step 1:** test `get stops at 5 MB`, `get gives up when the signal aborts`, `get tells a missing file from storage being down`, `get logs no key or URL`, `a queued resize whose signal aborted never starts a process`, `resizeForAi gives the same bytes as the upload check`
- [ ] **Step 2:** FAIL → เขียน (`resizeForAi` ใช้คิว `oneAtATime` เดิม / รอเกินเวลาแล้วเลิกรอ แต่คิวไม่สะดุด) → PASS → commit `feat(api): load a stored slip and shrink it again`

### Task 4: `SlipReader` — คิว ลองใหม่ ใบค้าง

**Files:** Create `receipt/slip-reader.ts`, `apps/api/test/receipt-reading.db-spec.ts` / Modify `receipt.service.ts`, `receipt.controller.ts`, `receipt.module.ts`, `main.ts`, `test/support/app.ts`

**Interfaces — Consumes:** `SlipAi.read`, `toSlipFields`, `ReceiptStorage.get`, `resizeForAi` / **Produces:**
```ts
class SlipReader {
  start(receiptId: string, userId: string, resized: Buffer): void; // ไม่ throw ไม่ต้องรอ
  retry(userId: string, receiptId: string): Promise<Receipt>;
  releaseStuck(): Promise<void>; // จับ error เอง main.ts เรียกได้เลย
  idle(): Promise<void>;         // test และตอนปิด api
}
```

- [ ] **Step 1:** test (ใช้ `FakeSlipAi`):
  - `upload answers before the AI does and the slip ends EXTRACTED`
  - `sending the same id again does not read twice`
  - `two claims at once call the AI once`
  - `each AI problem ends FAILED with every ai field empty` (รวม no-key และ timeout ที่เวลาจำลอง 30 วินาที)
  - `the fifth slip waits as UPLOADED and is read when a place frees` / `a third slip of one user waits while another user is read`
  - `retry: two clicks count once` / `the fourth is 400` / `no free place is 503 and costs nothing` / `slips of others are 404`
  - `a late answer of the first try does not replace the second try`
  - `deleted while reading stays deleted` / `category deleted while reading becomes null`
  - `suspended before the claim is not read, read after activation` / `suspended after the claim finishes`
  - `releaseStuck: PROCESSING older than 60 s is FAILED, younger is left, UPLOADED is read`
  - ใบค้างที่รูปใช้ไม่ได้ แยก 3 test: `a stored file that is gone`, `storage that is down`, `a stored image that cannot be shrunk` → FAILED, ไม่เรียก AI, ไม่อ่านซ้ำเอง, ใบถัดไปในคิวอ่านได้, log ชนิดปัญหาต่างกันและไม่มี key ของไฟล์
  - `a result that cannot be saved gives its place back and the slip is released later`
  - `logs hold the slip id and problem only`
- [ ] **Step 2:** FAIL → เขียนตามลำดับ: จองช่องใน memory → transaction (`lockUser`, เช็ค ACTIVE, `updateMany` แบบมีเงื่อนไข) → ทำงานนอก transaction ภายใต้ `AbortSignal.timeout(30_000)` → transaction เขียนผลด้วยเงื่อนไข `status: PROCESSING, retryCount, deletedAt: null` → คืนช่องใน `finally` แล้วหยิบ UPLOADED ใบเก่าสุดของผู้ใช้ ACTIVE ที่ยังไม่เต็มโควตา
- [ ] **Step 3:** `uploadOne` ส่ง `resized` ต่อหลัง `save` สำเร็จเฉพาะใบที่สร้างใหม่ / `main.ts` เรียก `releaseStuck()` หลัง listen และอีกครั้ง 90 วินาทีถัดมา (timer แบบ `unref`) / `list` และ `get` เรียกเมื่อเจอใบที่ยังไม่จบ ไม่เกิน 1 ครั้งต่อ 10 วินาที
- [ ] **Step 4:** รัน `pnpm --filter @expense/api test:db receipt` → PASS รวมของ Phase 5 → commit `feat(api): read slips in the background`

### Task 5: ยืนยันสลิป

**Files:** Create `receipt/confirm-receipt.ts`, `transaction/create-transaction.ts`, `apps/api/test/receipt-confirm.db-spec.ts` / Modify `transaction.service.ts`, `receipt.controller.ts`, `receipt-response.ts`, `packages/shared/src/receipt.schema.ts`

**Interfaces — Produces:**
```ts
export const receiptDetailSchema = receiptSchema.extend({
  aiDate: calendarDateSchema.nullable(), aiMerchant: z.string().nullable(),
  aiCategoryId: responseIdSchema.nullable(), retriesLeft: z.number().int().min(0).max(3),
});
export const confirmReceiptResultSchema = z.object({
  transaction: transactionSchema, remaining: z.number().int().min(0), nextReceiptId: responseIdSchema.nullable(),
});
```

- [ ] **Step 1:** test `makes one RECEIPT transaction and links it`, `FAILED can be confirmed by hand`, `INCOME with an income category works`, `two confirms at once give the same transaction`, `a second confirm with other values changes nothing`, `UPLOADED and PROCESSING are 409`, `confirm against delete: exactly one wins` (ทั้งสองลำดับ), `a bad category is 400 and the slip stays`, `next is the newest slip left, deleted and confirmed ones are skipped`, `ADMIN is 403 and slips of others are 404`, `aiCategoryId is hidden when the category is deleted, protected or INCOME`
- [ ] **Step 2:** FAIL → ย้ายกฎตรวจหมวด ช่องทาง และการสร้างจาก `TransactionService.create` ไป `create-transaction.ts` (รับ `source`) ใช้ทั้งสองที่ → PASS รวม `transaction.db-spec` → commit `feat(api): confirm a slip into a transaction`

### Task 6: เว็บ — รายการ, poll, หลังอัปโหลด

**Files:** Modify `lib/api/receipts.ts`, `slip-badge.tsx`, `slip-list.tsx`, `use-slip-upload.tsx` + test เดิม

**Interfaces — Produces:** `useReceipt(id)` คืน `ReceiptDetail`, `useRetryReceipt()`, `useConfirmReceipt()`

- [ ] **Step 1:** test `UPLOADED says กำลังอ่าน...`, `polls every 2 s until no slip is being read, then stops`, `after upload opens the slip`, `leaving during the upload does not pull the user back`
- [ ] **Step 2:** FAIL → เขียน (อ่านจบแล้ว invalidate `['dashboard']` ให้ badge ตรง) → PASS → commit `feat(web): follow slips while they are read`

### Task 7: เว็บ — หน้ายืนยัน

**Files:** Create `confirm-slip.tsx`, `slip-card.tsx`, `slip-reading.tsx` + test / Modify `slip-detail.tsx`, `transaction-form.tsx`, หน้า `slips/[id]`

**Interfaces — Consumes:** hooks จาก Task 6 / **Produces:** `TransactionForm` รับ `initial?: Partial<TransactionInput>` และ `aiFields?: ReadonlySet<'amount' | 'categoryId' | 'date' | 'note'>`

- [ ] **Step 1:** เปิด HTML และภาพของ Confirm Slip ทั้ง 3 frame ก่อนเขียน
- [ ] **Step 2:** test `EXTRACTED fills the form and marks only what the AI gave`, `editing a field removes its AI mark`, `a refetch does not wipe what the user typed`, `FAILED is an empty form dated today with retry`, `no retry button after three`, `retry shows reading again`, `the image opens large and closes`, `saving opens the next slip with "บันทึกแล้ว เหลืออีก 2 ใบ"`, `the last one returns to where the user came from`, `a lost answer then saving again goes on normally`, `slip confirmed or deleted elsewhere is explained`, `switching to รายรับ clears the category`
- [ ] **Step 3:** FAIL → เขียน / ฟอร์มผูก `key` กับ id + จำนวนครั้งที่ลองใหม่ ค่าเริ่มต้นจึงเปลี่ยนเฉพาะรอบอ่านใหม่ → PASS → commit `feat(web): confirm slip page`

### Task 8: ตรวจรวมและสลิปจริง

- [ ] รันคำสั่งตรวจครบใน `CLAUDE.md` ข้อ 6 แล้วไล่ checklist session-guide ข้อ 4
- [ ] ภาพเทียบ Stitch กับของจริงที่ 360 px ทุกหน้าที่แก้ (ใช้สลิปที่สร้างขึ้น ไม่มี token)
- [ ] วัด memory ตอนอ่าน 4 ใบพร้อมอัปโหลด 10 ใบ โดยใช้ `FakeSlipAi` ที่ค้างไว้
- [ ] ผู้ใช้ทดสอบตามข้อ 9 → ปรับ prompt ถ้าจำเป็น
- [ ] security review ด้วย sub-agent ใหม่ตาม `CLAUDE.md` → รายงานผู้ใช้ → ถามก่อน push

## 8. เอกสารที่จะแก้หลังผู้ใช้ตอบ (ก่อนเขียนโค้ด)

| เอกสาร | แก้อะไร |
|---|---|
| spec 6.1 | เริ่มอ่านเบื้องหลัง, ใบค้าง (Q2), การแปลงปี (Q4), ขอบเขต 30 วินาที (Q7) / ลบข้อความชั่วคราวของ Phase 5 |
| spec 9 | `SlipAi`, จำนวนอ่านพร้อมกัน (Q6), log, ค่าใช้จ่ายสูงสุดข้อ 3.10 / ทบทวนตัวเลข 13–24 บาทต่อเดือนหลังวัด token จริง |
| spec 10 F1 | หลังอัปโหลด (Q3), endpoint และ field (D1–D7), ใบถัดไป (Q5) |
| spec 11, 11.1 | ยืนยันซ้ำ (D3) / poll รวม UPLOADED (D12) |
| changelog | v2.50 |
| **ต้องขออนุญาต** design-system 1.5, 8.7 | ป้าย UPLOADED กลับเป็น "กำลังอ่าน..." / S1–S9 |
| **ต้องขออนุญาต** session-guide 6.4 #2 | ลำดับใบถัดไป (Q5) |

**SRS เวอร์ชันถัดไป** (ห้ามแก้ฉบับ 0.3 ที่ส่งแล้ว)

| ข้อ | เดิม | แก้เป็น |
|---|---|---|
| FR-41, 8.1 | prompt สั่ง AI แปลงปี และปี 2 หลักเป็น พ.ศ. เสมอ | AI ตอบปีตามที่พิมพ์ ระบบแปลงเอง ปี 2 หลักเลือกปีที่ใกล้ปีปัจจุบันที่สุด ถ้าวันไม่มีจริงหรือเป็นอนาคต → อ่านไม่สำเร็จ (Q4, spec v2.52) |
| O1, NFR-03 | 30 วินาที | นับตั้งแต่เริ่มอ่าน (PROCESSING) ไม่รวมเวลารอคิวใน UPLOADED (Q7) |

## 9. ทดสอบกับสลิปจริง (ผู้ใช้ทำบนเครื่องตัวเอง)

รูปจะถูกส่งไปที่ Claude API จริง และรูปต้นฉบับอยู่ใน R2 ของผู้ใช้ / เก็บรูปและตารางผลไว้**นอก repo**

**เตรียม**
1. เสร็จแล้ว: เติมเครดิต $5 แบบปิด auto-reload และใส่ `ANTHROPIC_API_KEY` ใน `apps/api/.env`
2. เปิด api: ใบ UPLOADED ที่ค้างจาก Phase 5 จะถูกอ่านทันที ใบที่ลบไฟล์ใน Cloudflare ไปแล้วจะเป็น "อ่านไม่สำเร็จ"

**สลิป 5–10 ใบ ให้ครบแบบเหล่านี้**

| แบบ | ดูอะไร |
|---|---|
| โอนเงิน 2–3 ธนาคาร | ยอด, ปี พ.ศ. 4 หลักและ 2 หลัก |
| พร้อมเพย์ / QR ร้านค้า | ชื่อร้าน |
| มีค่าธรรมเนียม | ต้องไม่หยิบค่าธรรมเนียมหรือยอดคงเหลือ |
| แอปภาษาอังกฤษ (ปี ค.ศ.) | วันที่ไม่กลายเป็น 1983 |
| ใบเสร็จกระดาษถ่ายด้วยมือถือ | 720 px ยังชัดไหม |
| ใบเสร็จยาว | ข้อจำกัดในข้อ 1 |
| รูปที่ไม่ใช่สลิป | ต้อง "อ่านไม่สำเร็จ" |
| รูปกล้อง 24–48 MP (ถ้าเครื่องมี) | เกิน 5 MB ไหม |

**จดต่อใบ (ไม่ต้องจดยอดหรือชื่อ):** แบบไหน / ยอด วันที่ ร้าน หมวด ถูกหรือผิด / ใช้กี่วินาที

**ลองเพิ่ม**
- ใส่ key ผิดแล้วเปิด api ใหม่: สลิปต้อง "อ่านไม่สำเร็จ" กรอกเองแล้วบันทึกได้ หน้าอื่นปกติ
- ปิด api ระหว่าง "กำลังอ่าน..." แล้วเปิดใหม่: ภายใน 2 นาทีต้องเป็น "อ่านไม่สำเร็จ"
- กด "บันทึกรายการ" รัวๆ: ได้รายการเดียว

**เกณฑ์ที่เสนอ:** ยอดและวันที่ต้องถูกทุกใบที่เป็นสลิปธนาคาร / ร้านและหมวดผิดได้เพราะแก้ในฟอร์มได้ / มีใบที่ยอดหรือวันที่ผิด → ปรับ prompt หรือ effort ก่อน ยังผิดจึงคุยเรื่อง 1,000 px หรือเปลี่ยน model

### ผลสลิปจริง (28 Dec 2026)

ผู้ใช้ทดสอบบนเครื่องตัวเอง 4 ใบ: จ่ายผ่าน QR 3 ใบ, จ่ายประกันสังคม 1 ใบ

| ดูอะไร | ผล |
|---|---|
| ยอด, วันที่, ร้าน | ถูก 4/4 |
| หมวด | ถูก 2/4 อีก 2 ใบ AI เลือก "อื่นๆ" แทนที่จะเว้นว่าง → แก้ prompt แล้ว (spec v2.53 ข้อ 9) |
| รูปที่ไม่ใช่สลิป | อ่านไม่สำเร็จ ตามที่ควรเป็น |
| กดบันทึกรัวๆ | ได้ 1 รายการ |

หลังแก้ prompt ลองกับ Claude จริงด้วยรูปสมมติ 4 ใบ: ร้านสะดวกซื้อ → ว่าง, ประกันสังคม → ว่าง, รถไฟฟ้า → เดินทาง, ร้านก๋วยเตี๋ยว → มื้อหลัก / ยอดและวันที่ถูกทุกใบ

**ยังไม่ได้ลอง:** ใบเสร็จร้านค้าจริง, สลิปโอนเงินหลายธนาคาร, รูป 24–48 MP

## 10. ผล security review (27 Dec 2026)

sub-agent ใหม่เป็นคนหา แล้วเปิดโค้ดยืนยันทุกข้อ ไม่มีข้อระดับ high และไม่พบทางเข้าถึงข้อมูลของคนอื่น

| ข้อ | เรื่อง | ผู้ใช้ตัดสิน |
|---|---|---|
| R1 | ไม่มีเพดานเรียก Claude รวมทั้งระบบ | ไม่เพิ่ม env ใช้ยอดเงินที่เติมไว้เป็นเพดานตาม SRS NFR-19 / ทบทวนก่อนเปิดให้คนทั่วไปสมัคร (spec ข้อ 16) |
| R2 | 200 ครั้งต่อวันไม่ใช่เพดานจริง | แก้ข้อความใน spec ข้อ 9 |
| R3 | ผู้ใช้ไม่กี่คนที่อัปโหลดรัวๆ ทำให้คนอื่นรอคิวนานขึ้น | รับไว้: ผู้ใช้ละ 2 ช่องและลิมิต 50 ใบต่อวันจำกัดคิวอยู่แล้ว ใบที่รอไม่หาย แค่ช้า และแอปมีผู้ใช้น้อย |
| R4 | DB ค้างตอนดึงหมวดแล้วช่องอ่านไม่ถูกคืน | แก้แล้ว |
| R5 | ข้อมูลและรูปสลิปอาจค้างใน cache ของเบราว์เซอร์หลัง logout | แก้แล้ว: no-store ทั้งคู่ วัดใน Chromium และ WebKit แล้วรูปโหลดครั้งเดียว ไม่กะพริบตอนกดขยาย |
| R6 | ถ้า sharp ถูกเจาะ process ลูกอาจอ่าน env ของ process แม่ | รับไว้: ต้องมีช่องโหว่ใน libvips ก่อน และแยก OS user ขึ้นกับ host ที่ deploy / ป้องกันด้วยการอัปเดต sharp |
| R7 | ใช้ id เดิมส่งรูปคนละใบหลังบันทึกล้มเหลว รูปที่เก็บอาจไม่ตรงกับที่ AI อ่าน | รับไว้: กระทบแค่สลิปของตัวเอง และหน้าเว็บส่งไฟล์เดิมเสมอเมื่อใช้ id เดิม |
