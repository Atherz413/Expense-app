# Phase 8 — Admin — แผน

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **สถานะ: ผู้ใช้รับแล้ว (23 Dec 2026)** — Q1–Q7 = ก ทั้งหมด (Q2 รอ cron ตาม spec เดิมและ SRS FR-82) / Q8 อนุญาต / D8 เปลี่ยนเป็นนับ USER ทุกคนที่ผูก LINE รวมคนที่ถูกระงับ / D ที่เหลือรับทั้งหมด / เพิ่ม: รอ lock ครบ 2 คำสั่ง, พิสูจน์ว่า test จับได้, test:layout 3 หน้า
> **วิธีลงมือ:** Native ใน session นี้ / Task 4 และ Task 8 ให้ sub-agent ใหม่ที่ไม่ได้เขียนโค้ดตรวจแยก / **หยุดรายงานผู้ใช้หลัง Task 5 ก่อนเริ่มหน้าเว็บ**
> อิง: spec v2.45 ข้อ 4, 5, 7, 8, 10 (Admin, F2), 11, 11.1 / SRS 0.3 FR-80–FR-8x / design-system ข้อ 1.5, 5, 8 / session-guide ข้อ 4, 6.2, 6.3, 6.4
> branch `feat/phase-8-admin` จาก `feat/phase-5-receipt-upload` (`5f08eec`) — **ห้าม commit ลง branch ของ Phase 5 และห้าม merge PR #11**

**เป้าหมาย:** ADMIN จัดการหมวดตั้งต้น ดูรายชื่อผู้ใช้ (ค้นหา, กรองสถานะ, แบ่งหน้า) ระงับและเปิดบัญชี USER และดูสถิติรวม ตาม spec ข้อ 10 Admin

**สถาปัตยกรรม:** api มี module `admin` เดียว (controller 3 ตัว ทุกตัวอยู่ใต้ `/admin` และติด `@Roles('ADMIN')` ที่ระดับ class) / การลบ refresh token ตอนระงับเรียกผ่าน `RefreshTokenService` เพื่อให้กฎของ token อยู่ที่เดียว / เว็บมี 3 หน้าใต้ `/admin` เรียก api ผ่าน `lib/api/admin.ts` และใช้ component เดิมทั้งหมด

**Tech:** NestJS 12 + Prisma 7 + Zod (`packages/shared`) / Next.js 16 + TanStack Query + shadcn/ui

**ไม่ทำรอบนี้:** หยุดแจ้งเตือน LINE (Phase 7 — ข้อ 9) / ตัวเลข AI จริง (Phase 6 — ตอนนี้แสดง "—" เพราะยังไม่มีสลิปที่อ่านจบ)

**ไม่มี migration:** `User.status`, `DefaultCategory.deletedAt` และ partial unique index `("type", lower("name")) WHERE "deletedAt" IS NULL` มีตั้งแต่ Phase 0

---

## Global Constraints (ใช้กับทุก task)
- Prisma 7 เท่านั้น / soft delete ทุก query กรอง `deletedAt IS NULL` (ยกเว้นตัวเลขที่ spec บอกให้นับแถวที่ลบด้วย)
- "เดือนนี้" ใช้ Asia/Bangkok ผ่าน util ใน `packages/shared` **ห้ามใช้ `new Date()` หาวันหรือเดือน**
- Error response รูปแบบเดียว / Swagger ครบทุก endpoint / validation ด้วย Zod schema จาก shared ผ่าน `@Body({ schema })`, `@Query({ schema })`
- api ของ Admin **ห้ามส่ง** ยอดเงิน, รายการ, สลิปรายใบ, `lineUserId`, `lineLinkCode`, `passwordHash`, token, `failedLoginCount`, `lockedUntil`
- UI ภาษาไทย / วันที่ "3 Dec 2026" / ไม่ใส่สีหรือฟอนต์ตรง ใช้ token / ปุ่มอันตรายตาม design-system 5.1 (ทรงหยัก 4 มุม พื้นขาว ขอบแดงเข้ม) ไม่ใช่สี่เหลี่ยมเส้นซ้อนตาม Stitch
- Conventional Commits / ถามผู้ใช้ก่อน push

## Review Focus (สิ่งที่ผู้ใช้จะเจอแต่ spec ไม่ได้พูดถึงตรงๆ — มี test ใน task ที่ระบุ)
1. **ค้นด้วย `%`, `_`, ตัวพิมพ์ใหญ่ หรือภาษาไทย** → ถือเป็นตัวอักษรธรรมดา ไม่สนตัวพิมพ์ ("MIN@" เจอ `min@example.com`, "%" ไม่เจอทุกคน) — Task 3
2. **ระงับคนสุดท้ายในหน้าสุดท้ายตอนกรอง "ใช้งาน"** → หน้านั้นว่าง ต้องพาไปหน้าสุดท้ายที่ยังมีรายการ (spec ข้อ 11) — Task 7
3. **คนที่สมัคร 1 Dec 2026 เวลา 00:30 ไทย** (= 30 Nov 17:30 UTC) ต้องนับเป็นผู้ใช้ใหม่ของ Dec — Task 1, 5
4. **ลบหมวดตั้งต้น "ขนม" แล้วสร้าง "ขนม" ใหม่** ต้องได้ / ผู้ใช้ที่สมัครไว้ก่อนยังมี "ขนม" เดิม / คนที่สมัครใหม่ได้เฉพาะตัวใหม่ — Task 2
5. **กด "เปิดบัญชี" สองครั้ง หรือ ADMIN 2 แท็บกดระงับพร้อมกัน** → ได้ 200 ทั้งคู่ ไม่มี toast error — Task 4, 7

---

## 1. แบบหน้าจอ

**ที่อยู่ของแบบ:** `~/Desktop/DevNest/Personal Project/Stitch_code/Admin/` (ผู้ใช้ยืนยัน 23 Dec 2026 — `../Stitch_code` ไม่อยู่ข้าง worktree ของ Orca) และภาพ `~/Desktop/DevNest/Personal Project/Figma_img/`
- Section "Admin users" = `Screenshot 2569-12-15 at 16.42.01.png` — Admin Overview, Admin Users, — Loading, — No Search Results, — Error, Suspend User
- Section "Admin default categories" = `Screenshot 2569-12-15 at 16.42.06.png` — Admin Default Categories, — Loading, — Error, Add / Edit / Delete Default Category

**เปิดครบทั้ง 12 frame แล้ว HTML กับภาพตรงกันทุก frame** / Admin Overview มี "AI อ่านสำเร็จ (เดือนนี้)" แล้ว / ข้อความจาก HTML ที่ต้องใช้ตรงตัว:

| Frame | ข้อความ |
|---|---|
| Admin Overview | "ภาพรวมระบบ" / "ผู้ใช้ทั้งหมด" + "ใช้งาน N / ระงับ N" / "ผู้ใช้ใหม่เดือนนี้" / "รายการเดือนนี้" / "สลิปตามสถานะ" + "AI อ่านสำเร็จ (เดือนนี้)" + ป้าย กำลังอ่าน... / รอยืนยัน / อ่านไม่สำเร็จ / ยืนยันแล้ว / "ผูก LINE แล้ว" + "บัญชีที่เปิดแจ้งเตือนทาง LINE" / การ์ดลิงก์ "ผู้ใช้", "หมวดตั้งต้น" / "ออกจากระบบ" / ไม่มีปุ่ม ← |
| Admin Users | ช่องค้นหา placeholder "ค้นหาชื่อหรืออีเมล..." / ตัวกรอง "ทั้งหมด / ใช้งาน / ระงับ" / แถว: ชื่อ + ป้าย role + ป้ายสถานะ / อีเมล / "3 Dec 2026 · ผูก LINE แล้ว" หรือ "· ยังไม่ผูก LINE" / ปุ่ม "ระงับบัญชี" หรือ "เปิดบัญชี" (แถว ADMIN ไม่มีปุ่ม) / แบ่งหน้า |
| — No Search Results | "ไม่พบผู้ใช้ที่ตรงกับการค้นหา" / "ลองเปลี่ยนคำค้นหาหรือตัวกรองสถานะ" / "ล้างตัวกรอง" |
| — Error | "ไม่สามารถดึงรายชื่อผู้ใช้ได้ กรุณาลองใหม่อีกครั้ง" (ช่องค้นหาและตัวกรองยังอยู่) |
| Suspend User | "ระงับบัญชี มิน?" / "min@example.com · ผู้ใช้จะ login ไม่ได้และหยุดรับแจ้งเตือน LINE" / "ยกเลิก" / "ระงับบัญชี" |
| Admin Default Categories | "+ เพิ่มหมวดตั้งต้น" (ปุ่มหลักบนสุด) / สลับ รายจ่าย / รายรับ / หัวกลุ่ม คงที่, ผันแปร / แถวมี ⋯ |
| — Error | "ไม่สามารถดึงหมวดตั้งต้นได้ กรุณาลองใหม่อีกครั้ง" |
| Add / Edit Default Category | "เพิ่มหมวดตั้งต้น" / "แก้ไขหมวดตั้งต้น" / "ชื่อหมวด" + ตัวนับ "0 / 30" / placeholder "เช่น ขนม, ค่าเดินทาง, เงินเดือน" / แก้ไข: ประเภทเป็นข้อความ + "เปลี่ยนประเภทหลังสร้างไม่ได้" / "กลุ่มค่าใช้จ่าย" คงที่ / ผันแปร / "บันทึกการแก้ไข" |
| Delete Default Category | "ลบหมวดตั้งต้น ขนม?" / "มีผลกับผู้ใช้ที่สมัครใหม่เท่านั้น" / "ลบหมวดตั้งต้น" |

### จุดที่ Stitch ขัดกับ spec / design-system (DS)

| # | จุด | Stitch | ทำตาม |
|---|---|---|---|
| S1 | ปุ่ม "ระงับบัญชี", "ลบหมวดตั้งต้น" ใน dialog | สี่เหลี่ยมเอียงขอบแดงเส้นซ้อน | DS 5.1 ปุ่มอันตราย (ผู้ใช้สั่ง) ผ่าน `ConfirmDialog confirmVariant="danger"` |
| S2 | ตัวกรองสถานะ 3 ช่อง | กล่องไม่เอียง | ดู Q7 |
| S3 | สลับ รายจ่าย / รายรับ ในหน้าหมวดตั้งต้น | ไม่เอียง | DS 8.5 #4 เอียงทุกหน้า (ตัดสินแล้ว 22 Dec 2026) ใช้ `SegmentedToggle` เดิม |
| S4 | ป้าย role ADMIN / USER | กล่องเล็กไม่เอียง ADMIN พื้น `navy-950` ตัวขาว / USER พื้นเทาขอบ `navy-950` | DS ยังไม่มีป้าย role → เพิ่ม DS 8.8 (ขออนุญาต Q8) |
| S5 | ปุ่ม "ระงับบัญชี" / "เปิดบัญชี" ในแถว | ปุ่มรองเล็กชิดขวา | ขนาดเดียวกับ "ไม่ได้ตัด" (DS 8.6 #6) พื้นที่กด 44 |
| S6 | ข้อมูลตัวอย่าง ("ฟรีแลนซ์", "เงินปันผล") | มี | ข้อมูลจริงจาก api / ไม่ใช่แบบ |

### หน้าและสถานะที่ไม่มีแบบ (เสนอ)

| # | สถานะ | เสนอ |
|---|---|---|
| N1 | Admin Overview — Loading | skeleton ทรงเดียวกับการ์ดจริงแบบ Dashboard (DS 8.3 #5) / การ์ดลิงก์ "ผู้ใช้", "หมวดตั้งต้น" และ "ออกจากระบบ" **แสดงจริงตลอด** ไม่รอโหลด |
| N2 | Admin Overview — Error | `ErrorState` การ์ดเดียวแทนการ์ดตัวเลขทั้งหมด ข้อความ "ไม่สามารถดึงสถิติได้ กรุณาลองใหม่อีกครั้ง" / ลิงก์และออกจากระบบยังใช้ได้ |
| N3 | Admin Users — ว่างโดยไม่มีตัวกรอง | เกิดไม่ได้ (ADMIN เห็นตัวเองเสมอ) ใช้แบบ No Search Results ทุกกรณีที่ว่าง |
| N4 | Admin Default Categories — ประเภทนี้ไม่มีหมวดเหลือ | ดู Q6 |
| N5 | "เปิดบัญชี" | ทำทันทีไม่มี dialog (ผู้ใช้สั่ง) ปุ่มแสดง "กำลังเปิด..." กดซ้ำไม่ได้ → toast "เปิดบัญชี มิน แล้ว" |
| N6 | ระงับสำเร็จ / หมวดตั้งต้น | toast "ระงับบัญชี มิน แล้ว" / "เพิ่มหมวดตั้งต้นแล้ว" / "บันทึกการแก้ไขแล้ว" / "ลบหมวดตั้งต้นแล้ว" (รูปแบบเดียวกับหน้าหมวด) |
| N7 | สลิป UPLOADED ใน Overview | นับรวมในป้าย "กำลังอ่าน..." (ผู้ใช้สั่ง) แม้หน้าสลิปช่วง Phase 5 จะเขียน "อัปโหลดแล้ว" |
| N8 | desktop | ทั้ง 3 หน้าใช้ความกว้างหน้ารายการ 640 px (DS 4.1 #3) ผ่าน `PageShell width="list"` |

---

## 2. แนวทางที่พิจารณา (โครงของ api)

| แนวทาง | ข้อดี | ข้อเสีย |
|---|---|---|
| **ก. module `admin` เดียว ทุก route ใต้ `/admin`** (เลือก) | สิทธิ์ ADMIN ติดที่เดียวต่อ controller / test "Guest 401, USER 403 ทุก endpoint" วนจากรายการเดียว / Swagger รวมเป็นหมวด Admin | ต้อง export `RefreshTokenService` จาก `AuthModule` |
| ข. กระจายไป module เดิม (DefaultCategory ใน `category`, ระงับใน `auth`) | ใกล้ข้อมูลที่แก้ | controller ของ USER กับ ADMIN ปนใน module เดียว พลาด `@Roles` ได้ง่าย |
| ค. แยก module ต่อเรื่อง (`default-category`, `admin-user`, `admin-stats`) | module เล็ก | 3 module ที่มีผู้ใช้กลุ่มเดียวกัน ไม่ได้อะไรเพิ่ม |

**Endpoint (8 ตัว ทั้งหมด `@Roles('ADMIN')`):**

| Method | Path | ตอบ |
|---|---|---|
| GET | `/admin/stats` | `AdminStats` |
| GET | `/admin/users?q=&status=&page=&limit=` | `Paginated<AdminUser>` |
| POST | `/admin/users/:id/suspend` | `AdminUser` (200) |
| POST | `/admin/users/:id/activate` | `AdminUser` (200) |
| GET | `/admin/default-categories` | `DefaultCategory[]` (ไม่แบ่งหน้า) |
| POST | `/admin/default-categories` | `DefaultCategory` (201) |
| PATCH | `/admin/default-categories/:id` | `DefaultCategory` |
| DELETE | `/admin/default-categories/:id` | 204 |

**Field ของผู้ใช้ที่ api ส่ง (`AdminUser`):** `id`, `name`, `email`, `role`, `status`, `createdAt` (ISO 8601), `lineLinked: boolean` — ตรงกับคอลัมน์ SRS FR-81 / ไม่มีอย่างอื่น (ดู Global Constraints) / test ใช้ `.strict()` กัน field เกิน

---

## 3. คำถาม

### Q1. คำขอที่ทำงานค้างอยู่ตอนถูกระงับ — **ผู้ใช้ตอบ ก (23 Dec 2026)**
คำขอที่ผ่าน guard ไปแล้วก่อนถูกระงับทำต่อจนจบ / คำขอถัดไปได้ 401 / งานเบื้องหลังที่ไม่ผ่าน guard ต้องเช็คว่าบัญชียัง ACTIVE ก่อนเริ่ม: cron รายการประจำทำแล้ว (`recurring-cron.ts` เช็คทั้งตอนหาและหลังล็อก) / Phase 6 เช็คก่อนเรียก Claude API / Phase 7 เช็คก่อนส่ง LINE → แก้ spec ข้อ 10 Admin + จดใน spec ข้อ 13 ของ Phase 6, 7 (ข้อ 8)

### Q2. เปิดบัญชีคืนแล้วตามเก็บรายการประจำเมื่อไหร่ — **ผู้ใช้ตอบ ก (23 Dec 2026)**
รอ cron ครั้งถัดไป (00:05 หรือตอน api เริ่มทำงาน) ตาม spec F2 เดิมและ SRS FR-82 / ไม่เพิ่มโค้ดใน recurring / ไม่แก้ spec F2 / test: เปิดคืนแล้วรัน cron → รอบที่ค้างถูกตามเก็บครบ และวันที่ของรายการ = วันครบกำหนดเดิม (Task 4)
- ทางเลือกที่ไม่เลือก: ข ตามเก็บทันทีหลังเปิดบัญชี / ค ตามเก็บใน transaction เดียวกับการเปิดบัญชี

### Q3. "ผู้ใช้ทั้งหมด" / "ผู้ใช้ใหม่เดือนนี้" / "ผูก LINE แล้ว" นับ ADMIN ไหม — **ก**
- **ก (แนะนำ) นับเฉพาะ role USER** — spec ข้อ 4 ให้ ADMIN ใช้ feature บันทึกรายรับรายจ่ายไม่ได้ ตัวเลขควรสะท้อนคนที่ใช้แอปจริง / แต่หน้ารายชื่อผู้ใช้ยังแสดงแถว ADMIN ตาม Stitch
- ข นับทุก role — ตัวเลขตรงกับจำนวนแถวในหน้ารายชื่อ แต่ "ใช้งาน 120" จะรวม ADMIN ที่ไม่ได้ใช้แอป

### Q4. "สลิปตามสถานะ" นับช่วงไหน — **ก**
Stitch เขียน "(เดือนนี้)" เฉพาะบรรทัด AI
- **ก (แนะนำ) ทุกสลิปที่ยังไม่ลบ ไม่จำกัดเดือน** — เป็นภาพของ "ตอนนี้มีอะไรค้างอยู่" ตรงกับ Stitch ที่ยืนยันแล้ว 284 ใบซึ่งดูเป็นยอดสะสม
- ข เฉพาะที่อัปโหลดเดือนนี้ — สอดคล้องกับบรรทัด AI แต่ต้องแก้ข้อความบนการ์ด (ต่างจาก Stitch)

### Q5. "รายการเดือนนี้" นับจากอะไร — **ก**
- **ก (แนะนำ) `Transaction.date` อยู่ในเดือนนี้ ไม่นับที่ลบแล้ว** — นิยามเดียวกับ Dashboard A และหลอดบน Home
- ข `createdAt` อยู่ในเดือนนี้ — วัดว่าเดือนนี้มีการบันทึกกี่ครั้ง (รวมการบันทึกย้อนหลัง) แต่จะไม่ตรงกับตัวเลขที่ผู้ใช้เห็นใน Dashboard

### Q6. หมวดตั้งต้นของประเภทหนึ่งถูกลบจนหมด — **ก**
ตัวอย่าง: ADMIN ลบรายรับตั้งต้นทั้ง 5 หมวด
- **ก (แนะนำ) ลบได้** แท็บนั้นแสดง empty ("ยังไม่มีหมวดตั้งต้นรายรับ" + "ผู้ใช้ที่สมัครใหม่จะมีแค่ "ไม่ระบุหมวด" ของประเภทนี้") ไม่มีปุ่มเพราะ "+ เพิ่มหมวดตั้งต้น" อยู่บนสุดแล้ว — คนสมัครใหม่ยังใช้แอปได้เพราะมี "ไม่ระบุหมวด" และสร้างหมวดเองได้
- ข ห้ามลบหมวดสุดท้ายของประเภท (409) — กันพลาด แต่เพิ่มกฎที่ spec ไม่มี

### Q7. ตัวกรองสถานะ "ทั้งหมด / ใช้งาน / ระงับ" เอียงไหม — **ก**
- **ก (แนะนำ) ใช้ `SegmentedToggle` เดิม (เอียง −8° ข้อความตั้งตรง)** — ปุ่มสลับทุกตัวในแอปเอียงแล้ว (ผู้ใช้เลือก 22 Dec 2026) ไม่ต้องทำ component ใหม่ / ต่างจาก Stitch โดยตั้งใจ ติด `// 🔍 รีวิว:`
- ข ไม่เอียงตาม Stitch — ต้องเพิ่ม prop หรือ component ใหม่ และเป็นปุ่มสลับตัวเดียวในแอปที่ไม่เอียง

### Q8. ขออนุญาตแก้ design-system และ session-guide — **อนุญาต (23 Dec 2026)**
- design-system: เพิ่ม **ข้อ 8.8 Admin** — ป้าย role (S4), ปุ่มในแถวผู้ใช้ (S5), skeleton / error ของ Overview (N1, N2), empty ของหมวดตั้งต้น (Q6), ตัวกรองสถานะ (Q7) และเพิ่ม 2 แถวในตาราง 1.5: role ADMIN / USER
- session-guide: ข้อ 1 สถานะโค้ด (Phase 8 ทำก่อน 6, 7) และข้อ 1.1 ถ้า spec v2.46 กระทบ SRS (Q2 แก้ข้อความ FR ของการเปิดบัญชี)

### รายละเอียดเล็ก — **รับทั้งหมด (D8 แก้ตามผู้ใช้)**

| # | เรื่อง | เสนอ |
|---|---|---|
| D1 | เรียงรายชื่อผู้ใช้ | `createdAt` ใหม่ไปเก่า แล้ว `id` |
| D2 | ค้นหา | ค้นใน `name` หรือ `email` แบบมีคำอยู่ตรงไหนก็ได้ ไม่สนตัวพิมพ์ / `%` `_` `\` เป็นตัวอักษรธรรมดา (ใช้ `escapeLike` เดียวกับหน้าประวัติ ย้ายไป `common/escape-like.ts`) / trim / ≤ 100 ตัวอักษร / ว่าง = ไม่กรอง |
| D3 | ค้นตอนไหน | พิมพ์แล้วค้นเองหลังหยุดพิมพ์ 300 ms กลับหน้า 1 / เก็บ `q`, `status`, `page` ใน URL |
| D4 | ระงับ / เปิดซ้ำ | สถานะเป็นอยู่แล้ว → 200 ตอบข้อมูลปัจจุบัน (ระงับซ้ำยังลบ token อีกรอบ ซึ่งไม่มีเหลือแล้ว) |
| D5 | ระงับตัวเอง หรือ ADMIN อื่น / เปิดบัญชี ADMIN | 403 "ระงับหรือเปิดบัญชีผู้ดูแลระบบไม่ได้" / ไม่พบ id → 404 "ไม่พบผู้ใช้นี้" / id ผิดรูปแบบ → 400 |
| D6 | เปิดบัญชีคืน | ไม่สร้าง token ใหม่ (ถูกลบไปแล้วตอนระงับ) → ผู้ใช้ต้อง login ใหม่ / ไม่แตะ `failedLoginCount`, `lockedUntil` |
| D7 | % AI | ปัดลงเป็นจำนวนเต็ม (99.6% → 99%) ให้ 100% หมายถึงอ่านสำเร็จทุกใบจริง / ไม่มีสลิปที่อ่านจบ → `null` แสดง "—" |
| D8 | "ผูก LINE แล้ว" | USER **ทุกคน**ที่ `lineUserId` ไม่ว่าง **รวมคนที่ถูกระงับ** — ตรงกับ spec ("ผู้ใช้ที่ผูก LINE") และป้าย "ผูก LINE แล้ว" ในหน้ารายชื่อ (ผู้ใช้เลือก 23 Dec 2026) |
| D9 | `sortOrder` ของหมวดตั้งต้นใหม่ | ค่ามากสุดของทุกแถว (รวมที่ลบ) + 1 / เรียงด้วย `sortOrder` แล้ว `id` |
| D10 | ชื่อหมวดตั้งต้นซ้ำ | 409 "มีหมวดตั้งต้นชื่อนี้แล้ว" ใต้ช่องชื่อ / เทียบเฉพาะประเภทเดียวกัน ไม่สนตัวพิมพ์ ไม่นับที่ลบ / เช็คใน service + จับ unique violation (กดพร้อมกัน) |
| D11 | แก้หมวดตั้งต้น | `updateCategorySchema` เดิม (ไม่มี `type`) / รายรับส่ง `costType` มา → **400** "หมวดรายรับไม่มีกลุ่มค่าใช้จ่าย" เหมือนหมวดของ USER (ผู้ใช้เปลี่ยน 23 Dec 2026) / แก้หรือลบแถวที่ลบไปแล้ว → 404 "ไม่พบหมวดตั้งต้นนี้" |
| D12 | หลังระงับ / เปิด / แก้หมวดตั้งต้น | invalidate query ของหน้านั้น + `['admin','stats']` |
| D13 | ชื่อ query key / path | `['admin','stats']`, `['admin','users',query]`, `['admin','default-categories']` / หน้า `/admin`, `/admin/users`, `/admin/default-categories` |

---

## 4. ความปลอดภัยและการทำงานพร้อมกัน

**ระงับ (`AdminUserService.suspend`)** — DB transaction เดียว:
1. `lockUser(tx, targetId)` เป็นคำสั่งแรก (spec ข้อ 11 "refresh / logout / ระงับ ล็อกแถว User ก่อนเสมอ")
2. อ่านแถวใหม่หลังล็อก → ไม่พบ 404 / `role = ADMIN` (รวมตัวเอง เพราะผู้เรียกเป็น ADMIN เสมอ) → 403
3. `status = SUSPENDED`
4. `refreshTokens.revokeAllSessions(tx, targetId)` = `deleteMany({ where: { userId } })`

ผลที่ต้องพิสูจน์ด้วย test (DB จริง):

| สถานการณ์ | ผล |
|---|---|
| ระงับแล้วใช้ access token ใบเดิมที่ยังไม่หมดอายุ | 401 (guard หาแถว `RefreshToken` แรกของ login ไม่เจอ + status ไม่ใช่ ACTIVE) |
| login เข้ามาก่อน แล้วระงับตามมา | token ที่ login ได้ถูกลบตอนระงับ → `/auth/me` 401, refresh 401 |
| ระงับก่อน แล้ว login ตามมา | login อ่านสถานะหลังล็อก → 403 "บัญชีของคุณถูกระงับ..." ไม่ได้ token |
| refresh เข้ามาก่อน แล้วระงับตามมา | token ใหม่ถูกลบ → ใช้ต่อไม่ได้ |
| ระงับก่อน แล้ว refresh ตามมา | `rotate` ไม่เจอแถว → 401 |
| เปิดบัญชีคืน | refresh token และ access token เก่าทุกใบยัง 401 → ต้อง login ใหม่ แล้ว login ได้ |
| คำขอที่ผ่าน guard ไปก่อน (Q1) | ทำจนจบ ไม่ test (ตั้งใจให้เป็นแบบนี้) |

ใช้ `untilSomeoneWaits` (test/support/locks.ts) ทำให้ลำดับแน่นอน: เปิด transaction ถือ lock ของแถว User ไว้ → ยิงอีกคำสั่ง → รอให้มีคนรอ lock → ปล่อย

**การแยกสิทธิ์:** `@Roles('ADMIN')` ที่ class ของ controller ทั้ง 3 ตัว / controller ฝั่ง USER มี `@Roles('USER')` อยู่แล้ว ADMIN จึงเข้าไม่ได้ / หน้าเว็บ `/admin/*` กันด้วย `proxy.ts` (`route-access.ts`) อยู่แล้ว

---

## 5. ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `packages/shared/src/admin.schema.ts` (ใหม่) | `adminUserSchema`, `adminUserQuerySchema`, `adminStatsSchema`, `defaultCategorySchema` + type |
| `packages/shared/src/date.ts` | เพิ่ม `bangkokMonthBounds(month)` |
| `apps/api/src/common/escape-like.ts` (ใหม่) | ย้าย `escapeLike` จาก transaction.service |
| `apps/api/src/common/api-docs.ts` | เพิ่ม `ADMIN_ENDPOINT_ERRORS` |
| `apps/api/src/auth/refresh-token.service.ts` / `auth.module.ts` | เพิ่ม `revokeAllSessions(tx, userId)` / export `RefreshTokenService` |
| `apps/api/src/admin/admin.module.ts` | module |
| `apps/api/src/admin/default-category.controller.ts` + `.service.ts` | หมวดตั้งต้น |
| `apps/api/src/admin/admin-user.controller.ts` + `.service.ts` | รายชื่อ ระงับ เปิด |
| `apps/api/src/admin/admin-stats.controller.ts` + `.service.ts` | สถิติ |
| `apps/api/test/admin-*.db-spec.ts` | test ต่อเรื่อง + `admin-access.db-spec.ts` |
| `apps/web/lib/api/admin.ts` | hook ทั้งหมดของ Admin |
| `apps/web/app/admin/page.tsx`, `users/page.tsx`, `default-categories/page.tsx` | หน้า |
| `apps/web/components/admin/*` | `admin-overview.tsx`, `user-list.tsx`, `user-row.tsx`, `suspend-user-dialog.tsx`, `default-category-list.tsx` |
| `apps/api/test/support/locks.ts` | `untilSomeoneWaits(prisma, count = 1)` รอจนมีคำสั่งรอ lock อย่างน้อย `count` คำสั่ง |
| `apps/web/test/layout/no-horizontal-overflow.layout.test.tsx` | เพิ่ม 3 หน้า Admin + dialog ระงับ ที่ 360 px |
| `apps/web/components/categories/category-form-dialog.tsx`, `category-list.tsx` | แยกส่วนแสดงผลให้หน้าหมวดตั้งต้นใช้ซ้ำ (Task 8) |
| `apps/web/components/auth/temporary-account-page.tsx` | **ลบ** — ใช้อยู่ที่เดียวคือ `apps/web/app/admin/page.tsx` (เช็คด้วย grep 23 Dec 2026) / `GET /auth/me` ใน api ยังเก็บไว้ (มี test และ Swagger) |

---

## 6. Tasks (เขียน test ก่อน / commit แยก)

ก่อนเริ่ม: `docker compose up -d --wait` / `.env` และ `node_modules` ของ worktree นี้ (CLAUDE.md ข้อ 6) / DB port 5433

### Task 0: แก้ spec และเอกสาร (หลังผู้ใช้รับแผน)
- [ ] แก้ spec ตามข้อ 8 → v2.46 + 1 บรรทัดบนสุดของ `docs/spec-changelog.md`
- [ ] design-system 8.8 / session-guide (เฉพาะที่ได้รับอนุญาตใน Q8)
- [ ] Commit: `docs(spec): admin suspension, stats and default categories (v2.46)`

### Task 1: schema ร่วม + เดือนตามเวลาไทย

**Files:** Create `packages/shared/src/admin.schema.ts`, `admin.schema.test.ts` / Modify `date.ts`, `date.test.ts`, `index.ts`

**Produces:**
- `bangkokMonthBounds(month: string): { start: Date; end: Date }` (start รวม end ไม่รวม)
- `adminUserQuerySchema` = `paginationQuerySchema` + `q?: string` (trim, ≤ 100, ว่าง → undefined) + `status?: 'ACTIVE' | 'SUSPENDED'`
- `adminUserSchema` = `{ id, name, email, role, status, createdAt: string, lineLinked: boolean }`
- `adminStatsSchema` = `{ users: { total, active, suspended }, newUsersThisMonth, transactionsThisMonth, receipts: { reading, extracted, failed, confirmed }, aiSuccessPercent: number | null, lineLinked }` (ทุกตัว int ≥ 0, percent 0–100)
- `defaultCategorySchema` = `{ id, name, type, costType }` / input ใช้ `createCategorySchema`, `updateCategorySchema` เดิม

- [ ] **Step 1: test**
```ts
test('bangkokMonthBounds covers the Thai month', () => {
  const { start, end } = bangkokMonthBounds('2026-12');
  expect(start.toISOString()).toBe('2026-11-30T17:00:00.000Z');
  expect(end.toISOString()).toBe('2026-12-31T17:00:00.000Z');
});
test('adminUserQuerySchema trims q and drops it when blank', () => {
  expect(adminUserQuerySchema.parse({ q: '  ' }).q).toBeUndefined();
  expect(adminUserQuerySchema.parse({ q: ' Min ' }).q).toBe('Min');
  expect(adminUserQuerySchema.safeParse({ q: 'x'.repeat(101) }).success).toBe(false);
  expect(adminUserQuerySchema.safeParse({ status: 'DELETED' }).success).toBe(false);
});
```
- [ ] **Step 2:** `pnpm --filter @expense/shared test` → FAIL (ยังไม่มี export)
- [ ] **Step 3:** เขียน schema / `bangkokMonthBounds` ใช้ `bangkokDayBounds` + `addMonths`
- [ ] **Step 4:** test ผ่าน
- [ ] **Step 5:** `feat(shared): admin schemas and Bangkok month bounds`

### Task 2: api — module Admin + หมวดตั้งต้น

**Files:** Create `apps/api/src/admin/admin.module.ts`, `default-category.controller.ts`, `default-category.service.ts`, `apps/api/test/admin-default-category.db-spec.ts`, `apps/api/test/admin-access.db-spec.ts` / Modify `app.module.ts`, `common/api-docs.ts`

**Interfaces:** `DefaultCategoryService.list()`, `.create(input: CreateCategoryInput)`, `.update(id, input: UpdateCategoryInput)`, `.remove(id): Promise<void>` / `ADMIN_ENDPOINT_ERRORS = { 401: 'ยังไม่ได้เข้าสู่ระบบ หรือบัญชีถูกระงับ', 403: 'ไม่ใช่บัญชี ADMIN' }`

- [ ] **Step 1: test (`admin-default-category.db-spec.ts`)** ใช้ `loginAdmin`, `signUpUser`
  - `lists active defaults in sortOrder` — หลัง seed ได้ 20 แถว ลำดับตาม `DEFAULT_CATEGORIES`
  - `creates at the end` — `POST {name:'ของสะสม', type:'EXPENSE', costType:'FLEXIBLE'}` → 201, `sortOrder` = max + 1
  - `rejects a duplicate name in the same type, ignoring case` — "subscription" → 409 `details[0].path = 'name'` / "อื่นๆ" INCOME ซ้ำ → 409 / ชื่อเดียวกันคนละประเภท → 201
  - `allows reusing a deleted name` (Review Focus 4) — ลบ "ขนม" → สร้าง "ขนม" ได้ 201
  - `cannot change type` — PATCH `{name, type:'INCOME'}` → type คงเดิม (field แปลกถูกตัดทิ้ง)
  - `refuses costType for income` — PATCH หมวดรายรับ `costType:'FIXED'` → 400 ใต้ `costType` (D11 แก้ 23 Dec 2026)
  - `soft deletes` — DELETE 204 → GET ไม่มี / แถวใน DB มี `deletedAt` / DELETE ซ้ำ → 404 / PATCH แถวที่ลบ → 404
  - `only affects new sign-ups` (Review Focus 4) — มินสมัครก่อน → ADMIN ลบ "ขนม" และเปลี่ยนชื่อ "ที่พัก" เป็น "ค่าเช่า" → หมวดของมินยังเป็นเดิม / ฟ้าสมัครหลัง → ไม่มี "ขนม" มี "ค่าเช่า" รวม 21 หมวด
- [ ] **Step 2: test (`admin-access.db-spec.ts`)** ตาราง `ADMIN_ENDPOINTS: [method, path, body?][]` เริ่มจาก 4 endpoint ของ task นี้ (task 3–5 เพิ่มแถวของตัวเอง)
```ts
test.each(ADMIN_ENDPOINTS)('%s %s: guest 401, USER 403', async (method, path, body) => {
  expect((await request(server)[method](path).send(body)).status).toBe(401);
  const user = await signUpUser(app);
  expect((await user.api[method](path, body)).status).toBe(403);
});
```
  path ที่มี `:id` ใช้ UUID v7 ของจริง (หมวดตั้งต้นจาก seed / ผู้ใช้ที่สมัคร) เพื่อให้ได้ 403 ไม่ใช่ 404
- [ ] **Step 3:** `pnpm --filter @expense/api test:db admin-default-category admin-access` → FAIL (404)
- [ ] **Step 4:** เขียน module / controller (`@ApiTags('Admin')`, `@Roles('ADMIN')` ที่ class, Swagger ทุก endpoint) / service ตาม D9–D11 ใช้ `isUniqueViolation` เดิม
- [ ] **Step 5:** test ผ่าน
- [ ] **Step 6:** `feat(api): admin default categories`

### Task 3: api — รายชื่อผู้ใช้

**Files:** Create `admin-user.controller.ts`, `admin-user.service.ts`, `common/escape-like.ts`, `test/admin-user.db-spec.ts` / Modify `transaction.service.ts` (import `escapeLike` ใหม่), `admin-access.db-spec.ts`

**Interfaces:** `AdminUserService.list(query: AdminUserQuery): Promise<Paginated<AdminUser>>` / `toAdminUser(user): AdminUser` (export ใช้ใน Task 4)

- [ ] **Step 1: test**
  - `returns only the allowed fields` — `paginatedSchema(adminUserSchema.strict()).parse(body)` ผ่าน / ผูก `lineUserId` ให้มินใน DB → `lineLinked: true` และ body ไม่มีคำว่า `lineUserId`
  - `includes the ADMIN row` — ไม่กรอง → มีแถว role ADMIN
  - `newest first` — สมัคร 3 คนเรียงเวลา → ลำดับกลับกัน
  - `searches name or email, case-insensitive` (Review Focus 1) — `q=MIN@` เจอ `min@mail.com` / `q=ฟ้า` เจอชื่อ "ฟ้า" / `q=%` และ `q=_` → `total: 0`
  - `filters by status` — ระงับ 1 คนใน DB → `status=SUSPENDED` ได้ 1 / `status=ACTIVE` ไม่มีคนนั้น
  - `paginates` — 3 คน `limit=2` → `total: 4` (รวม ADMIN), `totalPages: 2`
- [ ] **Step 2:** เพิ่ม `GET /admin/users` ใน `ADMIN_ENDPOINTS` / รัน → FAIL
- [ ] **Step 3:** เขียน (D1, D2) ใช้ `toSkipTake` / `toPage` เดิม / `count` กับ `findMany` ใน `$transaction([...])` เดียว
- [ ] **Step 4:** test ผ่าน (รวม `transaction.db-spec` ที่เกี่ยวกับ `q`)
- [ ] **Step 5:** `feat(api): admin user list with search and status filter`

### Task 4: api — ระงับ / เปิดบัญชี

**Files:** Modify `admin-user.controller.ts`, `admin-user.service.ts`, `auth/refresh-token.service.ts`, `auth/auth.module.ts`, `test/support/locks.ts` / Create `test/admin-suspend.db-spec.ts`

**Interfaces:** `RefreshTokenService.revokeAllSessions(tx, userId): Promise<void>` / `AdminUserService.suspend(id): Promise<AdminUser>`, `.activate(id): Promise<AdminUser>` / `untilSomeoneWaits(prisma, count = 1)`

- [ ] **Step 1: เพิ่ม `count` ให้ `untilSomeoneWaits(prisma, count = 1)`** — รอจน `pg_stat_activity` มีคำสั่งรอ lock ≥ `count` / ที่ใช้อยู่เดิมไม่ต้องแก้ (ค่าเริ่มต้น 1)
- [ ] **Step 2: test (`admin-suspend.db-spec.ts`)**
  - `suspending revokes every session` — มิน login 2 เครื่อง → ระงับ 200 `status: 'SUSPENDED'` → `RefreshToken` ของมิน 0 แถว / access token ทั้ง 2 ใบ (ยังไม่หมดอายุ) → `/auth/me` 401 / refresh ทั้ง 2 ใบ → 401 / login → 403 ข้อความ "บัญชีของคุณถูกระงับ กรุณาติดต่อผู้ดูแลระบบ"
  - **การชนกัน (DB จริง)** วิธีทำให้ลำดับแน่นอน: test เปิด transaction ถือ `SELECT ... FOR UPDATE` แถวของมินไว้ → ยิงคำขอแรก → `untilSomeoneWaits(prisma, 1)` → ยิงคำขอที่สอง → **`untilSomeoneWaits(prisma, 2)`** (กันกรณี login ยังตรวจ bcrypt อยู่นอก transaction แล้ว test ผ่านโดยไม่ได้ชนกันจริง) → ปล่อย lock → Postgres ให้ lock ตามลำดับที่รอ / เช็คผล**ตามตารางข้อ 4 ทีละลำดับ** ไม่ใช่แค่ว่าไม่เหลือ token:

    | test | คำขอแรก → คำขอที่สอง | ผลที่ต้องได้ |
    |---|---|---|
    | `suspend then login` | ระงับ → login | ระงับ 200 / login **403** ไม่มี token ใน body / แถว RefreshToken 0 |
    | `login then suspend` | login → ระงับ | login **200** ได้ token / ระงับ 200 / access token ที่ได้ → `/auth/me` **401** / refresh token ที่ได้ → **401** / แถว 0 |
    | `suspend then refresh` | ระงับ → refresh | refresh **401** / แถว 0 |
    | `refresh then suspend` | refresh → ระงับ | refresh **200** ได้ token ใหม่ / token ใหม่ทั้ง access และ refresh → **401** / แถว 0 |
  - `the old access token is refused right after suspension` — access token ที่ยังไม่หมดอายุ (ออกไม่ถึง 1 นาที) → 401
  - `activating does not bring old tokens back` — ระงับ → เปิด 200 `ACTIVE` → access / refresh เก่ายัง 401 → login ใหม่ได้ 200
  - `is idempotent` (Review Focus 5) — ระงับ 2 ครั้ง → 200 ทั้งคู่ / เปิด 2 ครั้ง → 200 ทั้งคู่ / ยิงระงับ 2 คำขอพร้อมกัน → 200 ทั้งคู่
  - `cannot touch an ADMIN` — ระงับตัวเอง → 403 / สร้าง ADMIN คนที่ 2 ใน DB → ระงับ 403, เปิด 403 / id ไม่มีจริง → 404 / `not-a-uuid` → 400
  - `cron catches up after reactivation` (Q2 ก) — `freezeDate` 20 Dec 2026 / มินมี Netflix AUTO ฿419.00 รอบ 15 Dec และค่าไฟ REMIND รอบ 18 Dec ที่ยัง UPCOMING ขณะถูกระงับ → รัน `RecurringCron.run()` ตอนยังระงับ → ไม่มีอะไรเปลี่ยน → เปิดบัญชี → ยังไม่มีอะไรเปลี่ยน (ไม่ตามเก็บทันที) → รัน cron → Netflix มี Transaction `date = '2026-12-15'` ยอด `"419.00"` + รอบ PAID / ค่าไฟ OVERDUE / ทั้งคู่มีรอบถัดไป UPCOMING (15 Jan / 18 Jan 2027)
- [ ] **Step 3:** เพิ่ม 2 endpoint ใน `ADMIN_ENDPOINTS` / รัน → FAIL
- [ ] **Step 4:** เขียนตามข้อ 4 / `activate` ล็อกแถวเหมือนกัน แค่เปลี่ยนสถานะ ไม่สร้างและไม่ลบ token
- [ ] **Step 5:** test ผ่าน + `auth.db-spec`, `recurring.db-spec` ยังผ่าน
- [ ] **Step 6: พิสูจน์ว่า test จับได้จริง** — ลบ `lockUser` ใน `suspend` ชั่วคราว → รัน `admin-suspend` → ต้องมี test ที่ fail (คาดว่า `login then suspend` / `refresh then suspend` เพราะระงับไม่ต้องรอ lock จึงจบก่อน แล้วคำขอที่ถือ lock อยู่ได้ token ที่ใช้ต่อได้) → คืนโค้ด → ผ่าน / บันทึกผลจริงในรายงาน ถ้าไม่ fail ให้อธิบายเหตุผล
- [ ] **Step 7: sub-agent ตรวจแยก** — sub-agent ใหม่ที่ไม่ได้เขียนโค้ดอ่าน diff ของ Task 4 เทียบแผนข้อ 4 และ spec ข้อ 11 / session นี้ยืนยันทุกข้อกับโค้ด แก้ข้อที่จริง
- [ ] **Step 8:** `feat(api): suspend and reactivate users`

### Task 5: api — สถิติ

**Files:** Create `admin-stats.controller.ts`, `admin-stats.service.ts`, `test/admin-stats.db-spec.ts` / Modify `admin-access.db-spec.ts`

**Interfaces:** `AdminStatsService.get(): Promise<AdminStats>`

**สูตร** (เดือน = `currentMonthInBangkok()` / ช่วง timestamp = `bangkokMonthBounds` / ช่วงวัน = `monthRange`):

| ตัวเลข | สูตร | นับที่ลบ |
|---|---|---|
| `users.total / active / suspended` | `User` role USER group by `status` (Q3) | ไม่มีการลบ User |
| `newUsersThisMonth` | role USER, `createdAt` ใน `[start, end)` | — |
| `transactionsThisMonth` | `date` ในเดือน (Q5) | ไม่นับ |
| `receipts.reading` | UPLOADED + PROCESSING (N7) ทุกเดือน (Q4) | ไม่นับ |
| `receipts.extracted / failed / confirmed` | ตามสถานะ ทุกเดือน (Q4) | ไม่นับ |
| `aiSuccessPercent` | `floor(100 × ใบที่มี aiAmount ÷ ใบที่สถานะไม่ใช่ UPLOADED/PROCESSING)` เฉพาะ `createdAt` เดือนนี้ / ตัวหาร 0 → `null` (D7) | **นับ** (spec ข้อ 10) |
| `lineLinked` | role USER ทุกสถานะ, `lineUserId` ไม่ว่าง (D8) | — |

ใช้ `count` / `groupBy` ใน DB ทั้งหมด ไม่ดึงแถวมานับในแอป (spec 11.1)

- [ ] **Step 1: test** (`freezeDate('2026-12-20T03:00:00Z')`)
  - `counts users by status, USER only` — ADMIN 1, USER 3 (ระงับ 1) → `{ total: 3, active: 2, suspended: 1 }`
  - `new users follow the Thai month` (Review Focus 3) — `createdAt` `2026-11-30T17:30:00Z` → นับ / `2026-11-30T16:59:00Z` → ไม่นับ
  - `transactions this month skip deleted rows and other months`
  - `receipt statuses` — UPLOADED 2 + PROCESSING 1 → `reading: 3` / ใบที่ลบแล้วไม่นับ
  - `AI success rate` — เดือนนี้: EXTRACTED มียอด 1, CONFIRMED มียอด 1, FAILED 1, CONFIRMED ไม่มียอด (FAILED แล้วกรอกเอง) 1, ลบแล้วแต่มียอด 1, UPLOADED 1, เดือนก่อน EXTRACTED 1 → `floor(3/5 × 100) = 60`
  - `AI rate is null without finished slips` — มีแต่ UPLOADED → `null` (สภาพตอน Phase 5)
  - `line linked counts every USER with LINE, suspended included` — ACTIVE ผูก 1, SUSPENDED ผูก 1, ADMIN ผูก 1 → `2`
  - `exposes no money` — `adminStatsSchema.strict()` ผ่าน
- [ ] **Step 2:** เพิ่ม `GET /admin/stats` ใน `ADMIN_ENDPOINTS` (ครบ 8) / รัน → FAIL
- [ ] **Step 3:** เขียน
- [ ] **Step 4:** test ผ่าน
- [ ] **Step 5:** `feat(api): admin stats`

### Task 6: เว็บ — client + Admin Overview + ลบหน้าชั่วคราว

**Files:** Create `apps/web/lib/api/admin.ts`, `components/admin/admin-overview.tsx`, `admin-overview.test.tsx` / Modify `app/admin/page.tsx` / Delete `components/auth/temporary-account-page.tsx`

**Produces (`lib/api/admin.ts`):** `useAdminStats()`, `useAdminUsers(query)`, `useSuspendUser()`, `useActivateUser()`, `useDefaultCategories()`, `useCreateDefaultCategory()`, `useUpdateDefaultCategory()`, `useDeleteDefaultCategory()` — parse ด้วย schema จาก shared

- [ ] **Step 1: test (Vitest)**
  - แสดงตัวเลขครบ: "128", "ใช้งาน 120", "ระงับ 8", "97%", ป้าย 4 สถานะพร้อมจำนวน, "76"
  - `aiSuccessPercent: null` → "—"
  - loading → skeleton (`aria-label="กำลังโหลดสถิติ"`) และลิงก์ "ผู้ใช้", "หมวดตั้งต้น", "ออกจากระบบ" ยังอยู่ (N1)
  - error → "ไม่สามารถดึงสถิติได้ กรุณาลองใหม่อีกครั้ง" + "ลองใหม่" เรียก refetch / ลิงก์ยังอยู่ (N2)
  - ไม่มีปุ่ม "กลับ"
- [ ] **Step 2:** `pnpm --filter @expense/web test admin-overview` → FAIL
- [ ] **Step 3:** เขียนตาม Stitch `Admin Overview` (เปิด HTML คู่กับภาพ) ใช้ `PageShell` (ไม่มี back), `Card`, `StatusBadge` (tone ตาม DS 1.5), `Skeleton`, `ErrorState`, `LogoutButton` เดิม / ลบ `temporary-account-page.tsx` แล้ว `grep -rn TemporaryAccountPage apps/web` ต้องว่าง
- [ ] **Step 4:** test ผ่าน + `pnpm --filter @expense/web typecheck`
- [ ] **Step 5:** `feat(web): admin overview`

### Task 7: เว็บ — รายชื่อผู้ใช้ + ระงับ / เปิดบัญชี

**Files:** Create `app/admin/users/page.tsx`, `components/admin/user-list.tsx`, `user-row.tsx`, `suspend-user-dialog.tsx`, `user-list.test.tsx`

- [ ] **Step 1: test**
  - แถว: ชื่อ, ป้าย role, ป้ายสถานะ, อีเมล, "3 Dec 2026 · ผูก LINE แล้ว" / "· ยังไม่ผูก LINE"
  - แถว ADMIN ไม่มีปุ่ม / ACTIVE → "ระงับบัญชี" / SUSPENDED → "เปิดบัญชี"
  - "ระงับบัญชี" → dialog "ระงับบัญชี มิน?" + "min@example.com · ผู้ใช้จะ login ไม่ได้และหยุดรับแจ้งเตือน LINE" → ยืนยัน → เรียก suspend → toast "ระงับบัญชี มิน แล้ว"
  - "เปิดบัญชี" → เรียก activate ทันทีไม่มี dialog / ระหว่างรอ "กำลังเปิด..." disabled / toast "เปิดบัญชี มิน แล้ว"
  - พิมพ์ค้นหา → หลัง 300 ms URL มี `q` และ `page` หายไป (D3)
  - ว่าง → "ไม่พบผู้ใช้ที่ตรงกับการค้นหา" + "ล้างตัวกรอง" ล้าง `q` และ `status`
  - error → "ไม่สามารถดึงรายชื่อผู้ใช้ได้ กรุณาลองใหม่อีกครั้ง" ช่องค้นหาและตัวกรองยังอยู่
  - `page` เกิน `totalPages` (Review Focus 2) → `router.replace` ไปหน้าสุดท้าย (ใช้ helper เดิมของหน้าประวัติ ถ้ามี)
  - กดเปิดบัญชีแล้วได้ 403 / 404 → toast ข้อความจาก api
- [ ] **Step 2:** รัน → FAIL
- [ ] **Step 3:** เขียนตาม Stitch `Admin Users` ทุก state ใช้ `PageShell` (← ไป `/admin`), `SegmentedToggle` (Q7 ติด `// 🔍 รีวิว:`), `Pagination`, `ConfirmDialog confirmVariant="danger"` (S1), `EmptyState` (`search-x`), `ErrorState`, `ListCardSkeleton`
- [ ] **Step 4:** test ผ่าน
- [ ] **Step 5:** `feat(web): admin user list with suspend and reactivate`

### Task 8: เว็บ — หมวดตั้งต้น

**Files:** Modify `components/categories/category-form-dialog.tsx`, `category-list.tsx` (+ test เดิมต้องผ่าน) / Create `app/admin/default-categories/page.tsx`, `components/admin/default-category-list.tsx`, `default-category-list.test.tsx`

**Refactor:** `CategoryFormDialog` รับ `save: { create(input), update(id, input) }` และ `copy: { addTitle, editTitle, addLabel }` จากภายนอก (หน้าหมวดของ USER ส่งค่าเดิม) / แยกส่วนกลุ่ม "คงที่ / ผันแปร" + skeleton + error ใน `category-list.tsx` เป็น `CategoryGroups` ที่รับรายการกับ handler ให้ 2 หน้าใช้ร่วม — ห้ามเปลี่ยนหน้าตาหรือพฤติกรรมของหน้าหมวด USER

- [ ] **Step 1: test**
  - รายจ่ายแบ่ง "คงที่" / "ผันแปร" / รายรับไม่มีหัวกลุ่ม / ไม่มีแถว "ไม่ระบุหมวด"
  - "+ เพิ่มหมวดตั้งต้น" → dialog "เพิ่มหมวดตั้งต้น" placeholder "เช่น ขนม, ค่าเดินทาง, เงินเดือน" → 409 แสดงใต้ช่อง "มีหมวดตั้งต้นชื่อนี้แล้ว"
  - ⋯ → แก้ไข → "แก้ไขหมวดตั้งต้น" ประเภทเป็นข้อความ + "เปลี่ยนประเภทหลังสร้างไม่ได้" → "บันทึกการแก้ไข"
  - ⋯ → ลบ → "ลบหมวดตั้งต้น ขนม?" + "มีผลกับผู้ใช้ที่สมัครใหม่เท่านั้น" → ปุ่มอันตราย "ลบหมวดตั้งต้น"
  - ประเภทที่ไม่มีหมวด → empty ตาม Q6
  - loading / error "ไม่สามารถดึงหมวดตั้งต้นได้ กรุณาลองใหม่อีกครั้ง"
  - test หน้าหมวดของ USER เดิมผ่านทั้งหมด
- [ ] **Step 2:** รัน → FAIL
- [ ] **Step 3:** refactor แล้วเขียนหน้าตาม Stitch `Admin Default Categories` ทุก state + 3 dialog
- [ ] **Step 4:** test ผ่าน
- [ ] **Step 5: sub-agent ตรวจแยก** — sub-agent ใหม่ที่ไม่ได้เขียนโค้ดเทียบหน้าหมวดของ USER ก่อน / หลัง refactor (หน้าตา, พฤติกรรม, test เดิม) / session นี้ยืนยันทุกข้อ
- [ ] **Step 6:** แยก 2 commit: `refactor(web): share category form and groups` แล้ว `feat(web): admin default categories`

### Task 9: ตรวจครบ + ภาพเทียบ
- [ ] **test:layout 360 px** เพิ่มใน `no-horizontal-overflow.layout.test.tsx`: `AdminOverview` (ตัวเลข 7 หลักทุกช่อง), `UserList` (ชื่อ `'W'.repeat(50)` ไม่มีช่องให้ตัดบรรทัด + อีเมลยาว 254 ตัว + ป้าย ADMIN / ระงับ + ปุ่ม), dialog "ระงับบัญชี ...?" ด้วยชื่อและอีเมลเดียวกัน, `DefaultCategoryList` (ชื่อ 30 ตัว `'W'.repeat(30)`) → ไม่มีอะไรกว้างเกินจอ
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm test:layout && pnpm build && pnpm format:check` ผ่านทั้งหมด (รายงานผลจริง)
- [ ] `pnpm dev` แล้วลองจริง: ADMIN ระงับมิน → แท็บของมินกดอะไรก็ได้ → กลับหน้า login / เปิดคืน → มิน login ใหม่ได้
- [ ] Swagger `/docs` มีหมวด Admin 8 endpoint body / query schema ครบ
- [ ] ภาพเทียบ Stitch กับของจริงที่ 360 px: Overview (ปกติ / loading / error), Users (ปกติ / loading / ไม่พบ / error / dialog ระงับ), หมวดตั้งต้น (ปกติ / loading / error / เพิ่ม / แก้ / ลบ) — ภาพต้องไม่มี token
- [ ] ไล่ checklist session-guide ข้อ 4 (ภาษา, วันที่ "3 Dec 2026", Pagination เฉพาะรายชื่อผู้ใช้, soft delete หมวดตั้งต้น, สีป้าย DS 1.5, ไม่มี `new Date()` หาเดือน, ไม่มีสีตรง)

### Task 10: Security review (ก่อนเปิด PR ตาม CLAUDE.md)
- [ ] sub-agent ใหม่ที่ไม่ได้เขียนโค้ด รัน `/security-review` กับ diff เทียบ `feat/phase-5-receipt-upload` / สั่งให้ดูเป็นพิเศษ: endpoint ไหนลืม `@Roles('ADMIN')`, field ส่วนตัวที่หลุด (ข้อ 2), การระงับกับ login / refresh พร้อมกัน, การค้นหา (LIKE injection), ADMIN ระงับ ADMIN
- [ ] session นี้เปิดโค้ดยืนยันทีละข้อ → รายงานภาษาไทยให้ผู้ใช้ **รวมข้อที่ตัดสินว่าไม่จริงพร้อมเหตุผล** / แก้ข้อที่จริงเป็น commit `fix(api): ...`
- [ ] บันทึกผลในแผนนี้ (หัวข้อใหม่ท้ายไฟล์)

### Task 11: PR
- [ ] **ถามผู้ใช้ก่อน push**
- [ ] `gh pr create --base feat/phase-5-receipt-upload` / คำอธิบายภาษาไทย: สิ่งที่ทำ, spec v2.46, ภาพเทียบ 360 px, ผล security review, ข้อ 7 (ทำอะไรหลัง PR #11 merge)

---

## 7. หลัง PR #11 (Phase 5) merge
1. GitHub จะย้าย base ของ PR นี้เป็น `main` ให้เองเมื่อ branch ของ Phase 5 ถูกลบ ถ้าไม่ย้ายให้แก้ base เป็น `main` เอง
2. ถ้า PR #11 ถูก squash หรือมี commit เพิ่มหลัง `5f08eec`: `git fetch origin && git rebase --onto origin/main 5f08eec feat/phase-8-admin` แล้วแก้ conflict
3. **เลขเวอร์ชัน spec:** ถ้า Phase 5 แก้ spec เพิ่ม (เช่น ผลวัดตอนต่อ R2 จริง) จนใช้ v2.46 ไปแล้ว ให้เลื่อนเลขของ Phase 8 และย้ายบรรทัด changelog ให้อยู่บนสุด
4. spec ข้อ 13: Phase 5 ติ๊กเสร็จตามลำดับใน memory (R2 + iPhone → spec ข้อ 13 → merge) / Phase 8 ติ๊กหลัง PR นี้ merge
5. รันตรวจครบ (Task 9 ข้อแรก) อีกรอบบน base ใหม่ก่อน merge แล้ว force push (ถามผู้ใช้ก่อน)

## 8. spec ที่ต้องแก้ (Task 0 → v2.46)
| ข้อ | แก้ |
|---|---|
| 10 Admin | (1) คำขอที่ผ่าน guard ไปแล้วก่อนถูกระงับทำต่อจนจบ คำขอถัดไปได้ 401 (Q1) (2) งานเบื้องหลังที่ไม่ผ่าน guard เช็คว่าบัญชียัง ACTIVE ก่อนเริ่ม: cron (มีแล้ว) / Phase 6 ก่อนเรียก Claude API / Phase 7 ก่อนส่ง LINE (3) ระงับ / เปิดซ้ำได้ผลเดิม 200 / ระงับหรือเปิด ADMIN (รวมตัวเอง) 403 (4) เปิดคืนไม่คืน token ต้อง login ใหม่ (5) field ที่ api ส่ง (ข้อ 2) (6) สูตรสถิติตามตารางใน Task 5 + Q3–Q5, D7, D8 (7) หมวดตั้งต้นที่ลบจนหมดประเภท (Q6) |
| 8 | sortOrder ของหมวดตั้งต้นที่ ADMIN เพิ่ม = ค่ามากสุด + 1 (D9) |
| 13 | ลำดับ: Phase 8 ทำก่อน 6, 7 ระหว่างรอ R2 / Phase 6 เพิ่ม "เช็ค ACTIVE ก่อนเรียก Claude" / Phase 7 เพิ่มข้อ 9 |

## 9. จดไว้ให้ Phase อื่น
- **Phase 6:** งานอ่านสลิปเช็ค `User.status = ACTIVE` ก่อนเรียก Claude API (ทั้งตอนอัปโหลดและตอนกด "ลองใหม่") / หลังมี AI ตัวเลข "% AI อ่านสำเร็จ" ในหน้า Admin จะมีค่าเอง ไม่ต้องแก้ Admin / ตรวจว่าป้าย "กำลังอ่าน..." ใน Overview ยังนับ UPLOADED + PROCESSING
- **Phase 7:** หยุดแจ้งเตือน LINE ของผู้ใช้ที่ถูกระงับ — งาน 09:00 กรอง `user.status = ACTIVE` ทั้งตอนหาและก่อนส่งแต่ละข้อความ / แจ้งเตือนที่ค้างช่วงถูกระงับ: "ลงบัญชีให้แล้ว" และ "เลยกำหนด" ส่งย้อนหลังหลังเปิดคืนตามกฎเดิม / test: ระงับแล้วไม่ส่ง, เปิดคืนแล้วส่งรอบถัดไป

## 10. บันทึกระหว่างทำ (Task 0–5, 23 Dec 2026)
- **เพิ่มจากแผน — ห้ามใช้ชื่อ "ไม่ระบุหมวด" เป็นหมวดตั้งต้น** (`af415d3`): ระบบตรวจความปลอดภัยอัตโนมัติเจอว่าถ้า ADMIN สร้างหรือเปลี่ยนชื่อหมวดตั้งต้นเป็น "ไม่ระบุหมวด" คนที่สมัครหลังจากนั้นทุกคนจะชน unique index ของ Category แล้วสมัครไม่ได้ (500) → ตอบ 409 ใต้ช่องชื่อ / ข้อความติด `// 🔍 รีวิว:` รอผู้ใช้ตัดสิน แล้วจึงแก้ spec ข้อ 8
- **Task 4 Step 6 (ลบ `lockUser` ชั่วคราว):** test ยังผ่านทั้งหมด เพราะ `UPDATE "User"` ต้องได้ row lock ของแถวเดียวกันซึ่งชนกับ `FOR UPDATE` ของ login / refresh อยู่แล้ว / ลองเปลี่ยนโค้ดเพิ่ม: ไม่มี lock + ลบ token ก่อนเปลี่ยนสถานะ → fail 2 test (`login then suspend`, `refresh then suspend`) / ไม่ลบ token → fail 6 test / คืนโค้ดแล้วผ่าน
- **Task 4 Step 7–8 สลับลำดับ:** commit ก่อน (`7f94da4`) แล้วให้ sub-agent ตรวจ commit นั้น / ผลตรวจข้อ 1, 3 แก้ใน `450d0ad` / ข้อ 2 (`untilSomeoneWaits` นับทุก session ที่รอ lock) ไม่แก้ เพราะ `test:db` รันแบบ `--runInBand` บน DB `expense_test` แยก
- `2f8f01f` แก้ lint error ใน test ของ Task 3 ที่ commit ไปก่อนตรวจ lint
- shared export `userStatusSchema` เพิ่ม (ใช้ใน `adminUserSchema` และ service)

## 11. บันทึก Task 6–11 (23 Dec 2026)
- **ต่างจากแผน / เพิ่มเติม**
  - ย้ายช่องค้นหาของหน้าประวัติเป็น `components/ui/search-box.tsx` ใช้ร่วมกับรายชื่อผู้ใช้ (หน้าประวัติหน่วง 400 ms เท่าเดิม รายชื่อผู้ใช้ 300 ms ตาม spec)
  - `SegmentedToggle` แบ่งคอลัมน์ตามจำนวนตัวเลือก (2 หรือ 3) / `PageShell` ไม่ใส่ `back` ได้ (หน้า `/admin`) / `Loading` รับ `label`
  - design-system 8.8 #1 (ป้าย role) และ #4 แก้ให้ตรงค่าที่วัดจาก HTML ของ Stitch
  - `CategoryFormCopy` มี `addedToast` แยกจากป้ายปุ่ม (ผลตรวจ Task 8 ข้อ 2)
- **Task 8 ภาพก่อน / หลัง refactor (360 px, `docs/screenshots/phase-8/refactor-user-*.png`):** 5 ภาพเหมือนเดิมทุก pixel / แท็บรายรับต่างจากจังหวะกด (ถ่ายซ้ำแล้วเหมือนเดิมทุก pixel) / loading ต่างแค่สี skeleton ≤ 1 หน่วยจากจังหวะกะพริบ + ขอบมุมการ์ด 3 pixel
- **Task 8 sub-agent ตรวจแยก:** ไม่มีข้อสูง / กลาง / ต่ำ 2 ข้อ: (1) แท็บรายรับที่ว่างแสดงต่างจากเดิม แต่หน้า USER ไม่มีทางว่าง → ใส่คอมเมนต์ (2) toast ต่อคำจากป้ายปุ่ม → แยก `addedToast` (`cff2dce`)
- **ภาพเทียบ Stitch:** Stitch render ด้วย Playwright Chromium 360 px / ของจริง render component ใน Chromium ของ test:layout ด้วย api จำลองและฟอนต์จริง (ดาวน์โหลดมาเสิร์ฟชั่วคราว) / ไฟล์ช่วยถ่ายไม่ commit
- **ลองจริง (pnpm dev + Orca browser 360 px):** สมัครผู้ใช้ทดสอบอีเมลสมมติ → ADMIN ระงับผ่าน api ขณะผู้ใช้เปิด Home → กด Dashboard: api 401 → `/api/session` 401 → `/login` ครั้งเดียว ไม่มีคำขอเพิ่มใน 5 วินาที / login ตอนถูกระงับเห็น "บัญชีของคุณถูกระงับ..." / เปิดคืนแล้ว login เข้า Home ได้ / Swagger `/docs` หมวด Admin ครบ 8 endpoint
- **Security review (Task 10, sub-agent ใหม่):** ไม่พบ High / Medium / Low 2 ข้อ ยืนยันกับโค้ดแล้ว ไม่แก้:
  - L1 กันชื่อ "ไม่ระบุหมวด" ไว้ที่แอปเท่านั้น ไม่มี CHECK ใน DB — ผ่าน api ทำไม่ได้ (create และ update มี test) seed ไม่มีชื่อนี้ / เพิ่ม CHECK ได้ถ้าต้องการกันการแก้ DB ตรง
  - L2 `sortOrder` ของหมวดตั้งต้นซ้ำได้เมื่อ ADMIN สร้างพร้อมกัน 2 แท็บ — กระทบแค่ลำดับ (ตัดสินด้วย id) ไม่กระทบความปลอดภัยหรือการสมัคร
  - ข้อที่ตรวจแล้วปลอดภัย: สิทธิ์ทั้ง 8 endpoint, field ส่วนตัว, error filter ตัด query string, race ระงับ/login/refresh, mass-assignment, LIKE / SQL injection, ขีดจำกัด page/limit/q, XSS, open redirect, CSRF (Bearer token), rate limit

## 12. ตัวกรองกับ URL ที่ตามมาช้า (24 Dec 2026, หลัง PR review)
- **อาการ (เห็นตอนเน็ตช้า):** พิมพ์ต่อแล้วตัวอักษรหาย / เว้นวรรคท้ายหาย / ค้นแล้วกดตัวกรองอื่นก่อน URL เปลี่ยน คำค้นหาย / กดตัวกรองแล้วพิมพ์ค้น ตัวกรองหาย / ล้างตัวกรองตอนมีคำค้างแล้วคำเดิมกลับมา
- **สาเหตุจริง:** หน้าแม่สร้าง URL ถัดไปจาก filter ใน URL เก่า (`router.replace` เปลี่ยน URL หลังโหลดหน้าเสร็จ) ไม่ใช่จากค่าล่าสุดที่ผู้ใช้เลือก การนำทางครั้งหลังจึงทับครั้งก่อน / แก้ที่ SearchBox อย่างเดียว (จำคำที่ส่งไป) ไม่พอ: กันส่งซ้ำแล้วคำค้นหาย ไม่กันแล้วตัวกรองอื่นหาย
- **วิธีแก้:** `apps/web/lib/use-url-filter.ts` — `useOptimistic(filter)` + `startTransition(() => { setTarget(next); router.replace(...) })`
  - ช่องค้นหา แท็บ chip และ dialog แสดงและสร้างค่าถัดไปจาก `target` / การดึงข้อมูล การแบ่งหน้า และรายการใช้ filter จาก URL / transition จบ (URL เปลี่ยนแล้ว) `target` กลับมาเท่ากับ URL
  - ใช้ใน `user-list.tsx` และ `history-view.tsx`
  - SearchBox ไม่ต้องจำคำที่ส่ง: value เปลี่ยนเป็นคำอื่นที่ไม่ใช่ `text.trim()` → ช่องตาม value / เท่ากัน → ไม่ทับ
  - "ล้างตัวกรอง" ของหน้าประวัติยังเป็นลิงก์ (Cmd + คลิกเปิดแท็บใหม่ได้) แต่ `onNavigate` เรียก `change(defaultFilters())` แทน ไม่งั้นคำที่ค้างในช่องค้นหาส่งไปทับการล้าง
- **test:** กรณี URL ตามมาช้าอยู่ที่ `user-list.test.tsx` และ `history-view.test.tsx` ใช้ `test/lagging-router.tsx` (replace เปลี่ยน URL ใน transition ที่รอ `use(promise)`)
  - คลิก / พิมพ์ที่ทำให้เกิด replace ต้องอยู่ใน `act` แบบ async ไม่งั้น React ไม่ render หน้าที่รอโหลดใหม่ (ข้อจำกัดของ act)
  - mock `useRouter` ต้องคืน object เดิมทุก render เหมือน Next จริง ไม่งั้น effect ที่มี `go` วนไม่จบ
  - ใน vitest `next/link` เป็นตัวของ Pages Router (เรียก `onNavigate` เมื่อมี `RouterContext`) แอปจริงเป็นตัวของ App Router
- **ลองจริง (หน่วงโหลดหน้า 2 วินาที และไม่หน่วง ทั้ง 2 หน้า):** ค้นแล้วกดตัวกรอง / กดตัวกรองแล้วค้น / พิมพ์ต่อ / เว้นวรรคท้าย / ล้างตัวกรองตอนมีคำค้างและระหว่างรอผลค้น / ย้อนกลับ-ไปข้างหน้า / Cmd + คลิก "ล้างตัวกรอง" — ผ่านทั้งหมด
- **จังหวะที่เหลือ (ไม่ใช่ข้อผิดพลาด):** เน็ตปกติ ถ้าผลค้นมาเร็วกว่าที่กด ปุ่ม "ล้างตัวกรอง" จะหายไปก่อน (ผลค้นไม่ว่างแล้ว หรือกำลังโหลด) จึงกดล้างระหว่างรอผลค้นไม่ได้ ซึ่งถูกต้อง
- ปุ่มเล็กตอน loading: วงหมุนอยู่บรรทัดเดียวกับข้อความ (14 px) ปุ่มและแถวสูงเท่าเดิม / ปุ่มเล็กที่มี loading มีแค่ "เปิดบัญชี"
