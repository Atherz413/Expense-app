# ER Diagram — รายละเอียดสำหรับวาด (draw.io)
 
> สร้าง 9 Dec 2026 / อัปเดตล่าสุด 9 Dec 2026 อิง **project-spec v2.21** / ส่ง ER ภายในศุกร์ 11 Dec 2026
> เครื่องมือ: **draw.io** (ผู้ใช้วาดเอง) — ไฟล์นี้คือรายละเอียดตาราง / field / relation ที่ต้องวาด และใช้เขียน Prisma schema ตอน Phase 0
> **📤 ส่งผู้ตรวจแล้ว 17 Dec 2026** — ไฟล์ `ERD แอปบัญชีรายรับรายจ่าย v2.drawio` (ที่ Claude แก้ตามข้อ 7 ไม่มีการแก้เพิ่มก่อนส่ง — ผู้ใช้ยืนยัน 17 Dec 2026) = ตรงกับข้อ 3–4 ของไฟล์นี้ทุกตาราง ใช้เขียน Prisma schema ตอน Phase 0 ได้เลย — **ห้ามแก้ไฟล์ที่ส่งแล้ว** ถ้าต้องเปลี่ยน ER ให้แก้ spec ก่อน แล้วทำเป็นเวอร์ชันใหม่ (session-guide ข้อ 7)
> **สถานะ: ✅ ยืนยันแล้ว 9 Dec 2026** — ผู้ใช้ตอบ D1–D16 ครบ (spec v2.18 + v2.19) + แก้จากรีวิว (v2.20: D6, D10 / v2.21: ปิดจุดรอยืนยันของ D10) / ไม่มีจุดค้าง / ถ้าจะเปลี่ยนอะไรต่อจากนี้ ต้องแก้ spec ก่อนตาม session-guide ข้อ 3
> ถ้าไฟล์นี้ขัดกับ `project-spec.md` ให้ถือ spec
 
---
 
## 1. ข้อตัดสินใจ (ยืนยันแล้วทั้งหมด)
 
| # | เรื่อง | ผลการตัดสินใจ | เงื่อนไขเพิ่ม / เหตุผล | spec |
|---|---|---|---|---|
| **D1** | ชนิดของ id | **UUID v7** ทุกตาราง (`uuid` ใน Postgres) | id ของ Receipt หน้าเว็บสุ่มได้ ถ้าไม่ส่งมา api สร้างเอง (spec v2.41) เป็น UUID v7 เหมือนกัน / v7 เรียงตามเวลา index ไม่กระจาย / syntax Prisma 7: `@default(uuid(7))` (ใช้ Prisma 7 ตาม spec v2.28) | ข้อ 5, 11 |
| **D2** | `Transaction.date`, `RecurringOccurrence.dueDate`, `Receipt.aiDate` | เก็บเป็น **`date`** (ไม่มีเวลา) และรับ/ส่งใน API เป็น `"YYYY-MM-DD"` | timestamp อื่นทั้งหมดเป็น `timestamptz` UTC / **Phase 0:** หา "วันนี้" จาก Asia/Bangkok เป็น string ก่อนเสมอ ห้ามใช้ `new Date()` ตรงๆ (ช่วง 00:00–06:59 เวลาไทย วันที่จะเลื่อน) / ตัวอย่าง: 1 Dec 2026 00:30 ไทย = 30 Nov 17:30 UTC | ข้อ 11, 11.1, 13 |
| **D3** | ล็อกบัญชีเมื่อ login ผิด | `failedLoginCount` + `lockedUntil` ใน **User** | **เมื่อ `lockedUntil` หมดเวลา รีเซ็ต `failedLoginCount = 0` ก่อนนับใหม่** / ผิดครบ 5 → `lockedUntil = now + 15 นาที` / login สำเร็จ → รีเซ็ต | ข้อ 11 |
| **D4** | Refresh token | ตาราง **RefreshToken** / token เป็น**ค่าสุ่ม opaque** ไม่ใช่ JWT / `tokenHash` แบบ **SHA-256** (ไม่ใช้ bcrypt / argon2) | ค้นด้วย hash ได้ / token สุ่ม 256 bit เดาไม่ได้ / bcrypt ตัดที่ 72 byte / reuse: เจอ token ที่ `revokedAt` เกิน 30 วินาที → ลบทุก token ของ user (spec v2.32) / รหัสผ่านยังใช้ bcrypt | ข้อ 3, 5, 11 (v2.18) |
| **D5** | รหัสผูก LINE | `lineLinkCode` (6 หลัก, unique) + `lineLinkCodeExpiresAt` ใน **User** | **สุ่มใหม่ถ้ารหัสชน unique** / **webhook ค้นต้องเช็ค `lineLinkCodeExpiresAt > now` ด้วย** / ขอใหม่เขียนทับ / ใช้แล้วตั้งเป็น null / เก็บค่าตรงๆ ไม่ hash | ข้อ 10 F2 |
| **D6** | บันทึกการแจ้งเตือน LINE | ตาราง **LineNotification** + unique (`occurrenceId`, `type`) / แถว = **"ส่งสำเร็จแล้ว หรือไม่ต้องส่ง"** (v2.20) | ส่งไม่สำเร็จลง app log (ไม่ลงตาราง) แล้วรอบ 09:00 ถัดไปส่งให้ตามกฎส่งย้อนหลัง / **รอบ AUTO ที่ลงบัญชีในวันที่สร้างรายการประจำ → insert แถว AUTO_PAID (`sentAt` = now) ใน DB transaction เดียวกับการลงบัญชี** กันงานส่งย้อนหลังวันถัดไปส่ง "ลงบัญชีให้แล้ว" ซึ่งขัดกับกฎ "ไม่ส่ง LINE รอบที่เกิดในวันที่สร้าง" / REMIND ไม่ต้องทำอะไร (DUE_TODAY ที่เลยวันไม่ส่งอยู่แล้ว / OVERDUE วันถัดไปควรส่ง) | ข้อ 5, 10 F2 (v2.20) |
| **D7** | ชื่อห้ามซ้ำแบบไม่นับรายการที่ลบแล้ว | **partial unique index** บน `lower(name)` `WHERE "deletedAt" IS NULL` **+** ตรวจใน service (error ภาษาไทย) | ใช้กับ Category, PaymentChannel, RecurringItem, DefaultCategory / ใช้ **Prisma 7** (spec v2.28): partial index เป็น preview (`partialIndexes`) และยังไม่รองรับ expression `lower(name)` → เขียน raw SQL ใน migration ไม่เปิด preview (เช็ค 17 Dec 2026) | ข้อ 8, 13 |
| **D8** | "ลำดับเดิม" ของหมวด | `sortOrder` ใน Category และ DefaultCategory | `createdAt` ตอนสมัครเท่ากันหมด / หมวดที่ผู้ใช้สร้างเองได้ max + 1 / spec F1 แก้ให้ชัดว่า "ไม่ต้องเพิ่ม field" หมายถึงการนับหมวดที่ใช้บ่อยเท่านั้น | ข้อ 5, 8, 10 F1 |
| **D9** | ลบ DefaultCategory | **soft delete** (ไม่ใช่ hard delete ที่เคยเสนอ) | ตาม SRS FR-80 ที่อนุมัติแล้ว "ลบแบบ soft delete" / เพิ่ม `deletedAt` / unique (`type`, `lower(name)`) เป็น partial `WHERE "deletedAt" IS NULL` / ตอนสมัครคัดลอกเฉพาะที่ยังไม่ถูกลบ / หัวข้อ 7 ของ spec ไม่ต้องแก้ | ข้อ 5, 7, 8 |
| **D10** | ผลจาก AI ใน Receipt | แยกคอลัมน์ `aiAmount`, `aiDate`, `aiMerchant`, `aiCategoryId` | ชนิดข้อมูลชัด / `aiCategoryId` FK → Category / **ลบ/รวมหมวด → Receipt ที่ยังไม่ CONFIRMED และมี `aiCategoryId` = หมวดนั้น: ปลายทางเป็นหมวดปกติ → ย้ายไปหมวดปลายทาง / ปลายทางเป็น "ไม่ระบุหมวด" (หรือไม่เลือกปลายทาง) → ตั้ง `aiCategoryId = null`** ใน DB transaction เดียวกัน (v2.20–v2.21) / **หน้ายืนยันสลิปใช้ `aiCategoryId` เป็นค่าเริ่มต้นเฉพาะเมื่อหมวดยังไม่ถูกลบ, ไม่ใช่ `isProtected` และ type ตรงกับที่เลือกในฟอร์ม ไม่งั้นช่องว่าง** (กันพลาดอีกชั้น v2.21) | ข้อ 5, 7, 10 F1 (v2.21) |
| **D11** | ลิมิต 50 สลิป/วัน | **นับสลิปที่ลบแล้วด้วย** | กันอัปโหลดแล้วลบวนจนค่า AI ไม่มีเพดาน | ข้อ 10 F1 |
| **D12** | RecurringOccurrence | ไม่มี `userId` + partial unique (`recurringItemId`, `dueDate`) | **service คำนวณรอบใหม่ตอนแก้รายการประจำต้องข้ามวันที่มีรอบอยู่แล้ว** (เช่น รอบวันนี้ PAID แล้ว) ไม่ให้ชน unique จนได้ 500 | ข้อ 5, 10 F2 |
| **D13** | อีเมลไม่สนตัวพิมพ์ | เก็บตัวเล็ก + unique ธรรมดา | **trim + lowercase ใน Zod schema ที่ใช้ร่วมกัน ทั้งตอนสมัครและ login** | ข้อ 11, 13 |
| **D14** | `importBatchId` | uuid ที่เป็น null ได้ ยังไม่มีตาราง ImportBatch | เพิ่มตารางตอนทำส่วนเสริม | ข้อ 5, 10 |
| **D15** | User | ไม่มี `deletedAt` | ไม่มีการลบผู้ใช้ มีแต่ระงับบัญชี | ข้อ 5, 12 |
| **D16** | CHECK constraint | `costType` null ⇔ INCOME / `dueMonth` null ⇔ MONTHLY / `amount` 0.01 – 9,999,999.99 | ชั้นสุดท้ายหลัง Zod เขียนใน migration SQL | ข้อ 5, 11 |
 
---
 
## 2. Enum
 
| Enum | ค่า | ใช้ที่ |
|---|---|---|
| `Role` | USER, ADMIN | User |
| `UserStatus` | ACTIVE, SUSPENDED | User |
| `TransactionType` | INCOME, EXPENSE | Category, DefaultCategory, Transaction |
| `CostType` | FIXED, FLEXIBLE | Category, DefaultCategory |
| `TransactionSource` | MANUAL, RECEIPT, RECURRING, LINE, IMPORT | Transaction |
| `ReceiptStatus` | UPLOADED, PROCESSING, EXTRACTED, FAILED, CONFIRMED | Receipt |
| `RecurringCycle` | MONTHLY, YEARLY | RecurringItem |
| `RecurringMode` | AUTO, REMIND | RecurringItem |
| `OccurrenceStatus` | UPCOMING, PAID, OVERDUE, SKIPPED | RecurringOccurrence |
| `LineNotificationType` | AUTO_PAID, DUE_IN_3_DAYS, DUE_TODAY, OVERDUE | LineNotification |
 
---
 
## 3. ตาราง (10 ตาราง)
 
> ทุกตารางมี `createdAt` / `updatedAt` (timestamptz) ยกเว้นที่เขียนว่าไม่มี / **PK** = primary key, **FK** = foreign key, **UK** = unique, `?` = null ได้ / id ทุกตารางเป็น UUID v7 (D1)
 
### User
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| email | varchar(254) | UK | trim + lowercase ก่อนเก็บ (D13) |
| name | varchar(50) | | |
| passwordHash | varchar(60) | | bcrypt cost 10 |
| role | Role | | default USER |
| status | UserStatus | | default ACTIVE |
| failedLoginCount | int | | default 0 / รีเซ็ตเมื่อหมดล็อก (D3) |
| lockedUntil | timestamptz? | | D3 |
| lineUserId | varchar(33)? | UK | 1 LINE ผูกได้ 1 คน |
| lineLinkCode | char(6)? | UK | สุ่มใหม่ถ้าชน (D5) |
| lineLinkCodeExpiresAt | timestamptz? | | ค้นต้องเช็ค > now (D5) |
| | | | ไม่มี deletedAt (D15) |
 
### RefreshToken
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → User | index |
| tokenHash | char(64) | UK | SHA-256 hex ของ token สุ่ม (opaque ไม่ใช่ JWT) (D4) |
| expiresAt | timestamptz | | +7 วัน (sliding) |
| revokedAt | timestamptz? | | ถูกหมุนแล้ว (การยกเลิกแบบอื่นลบแถวทิ้ง spec v2.32) |
| createdAt | timestamptz | | ไม่มี updatedAt |
 
### DefaultCategory
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| name | varchar(30) | | partial unique (`type`, `lower(name)`) WHERE deletedAt IS NULL (D7, D9) |
| type | TransactionType | | แก้ไม่ได้หลังสร้าง |
| costType | CostType? | | เฉพาะ EXPENSE (D16) |
| sortOrder | int | | D8 |
| deletedAt | timestamptz? | | **soft delete ตาม SRS FR-80 (D9)** |
| | | | ไม่มี "ไม่ระบุหมวด" ในตารางนี้ / ตอนสมัครคัดลอกเฉพาะแถวที่ deletedAt IS NULL |
 
### Category
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → User | |
| name | varchar(30) | | partial unique (`userId`, `type`, `lower(name)`) WHERE deletedAt IS NULL (D7) |
| type | TransactionType | | แก้ไม่ได้หลังสร้าง |
| costType | CostType? | | เฉพาะ EXPENSE (D16) |
| isProtected | boolean | | default false / true เฉพาะ "ไม่ระบุหมวด" |
| sortOrder | int | | คัดลอกจาก DefaultCategory / สร้างเองได้ max + 1 (D8) |
| deletedAt | timestamptz? | | soft delete / ลบแล้วย้าย Transaction, RecurringItem ไปปลายทาง และจัดการ `Receipt.aiCategoryId` ตาม D10 (spec ข้อ 7) |
 
### PaymentChannel
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → User | |
| name | varchar(30) | | partial unique (`userId`, `lower(name)`) WHERE deletedAt IS NULL (D7) |
| deletedAt | timestamptz? | | soft delete |
 
### Transaction
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → User | |
| type | TransactionType | | |
| amount | numeric(12,2) | | CHECK 0.01–9,999,999.99 (D16) |
| date | date | | วันตามปฏิทิน API ส่ง "YYYY-MM-DD" (D2) |
| note | varchar(200)? | | |
| categoryId | uuid | FK → Category | ต้องมีเสมอ ("ไม่ระบุหมวด" เป็นตัวรองรับ) |
| paymentChannelId | uuid? | FK → PaymentChannel | |
| source | TransactionSource | | default MANUAL |
| importBatchId | uuid? | | ยังไม่มี FK (D14) |
| deletedAt | timestamptz? | | soft delete |
 
Index: (`userId`, `date`) ตาม spec 11.1, (`categoryId`), (`paymentChannelId`)
 
### Receipt
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | UUID v7 หน้าเว็บสุ่มได้ ถ้าไม่ส่งมา api สร้างเอง มีค่าก่อนเขียน DB เสมอ (D1, spec v2.41) |
| userId | uuid | FK → User | |
| imageKey | varchar(255) | | `receipts/{userId}/{receiptId}.{ext}` |
| status | ReceiptStatus | | default UPLOADED |
| retryCount | int | | default 0, สูงสุด 3 |
| aiAmount | numeric(12,2)? | | D10 |
| aiDate | date? | | D2, D10 |
| aiMerchant | varchar(200)? | | D10 |
| aiCategoryId | uuid? | FK → Category | D10 / ลบหมวด: ปลายทางปกติ → ย้าย, ปลายทาง "ไม่ระบุหมวด" → null (เฉพาะสลิปที่ยังไม่ CONFIRMED) |
| transactionId | uuid? | UK, FK → Transaction | 1:0..1 |
| createdAt | timestamptz | | = วันที่อัปโหลด, ใช้นับลิมิตรายวัน รวมสลิปที่ลบแล้ว (D11) |
| deletedAt | timestamptz? | | soft delete |
 
Index: (`userId`, `createdAt`), (`userId`, `status`) สำหรับ badge และ widget D
 
### RecurringItem
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| userId | uuid | FK → User | |
| name | varchar(50) | | partial unique (`userId`, `lower(name)`) WHERE deletedAt IS NULL (D7) |
| amount | numeric(12,2) | | CHECK (D16) |
| categoryId | uuid | FK → Category | ต้องเป็นหมวด EXPENSE (ตรวจใน service) |
| paymentChannelId | uuid? | FK → PaymentChannel | |
| cycle | RecurringCycle | | |
| dueDay | smallint | | 1–31 |
| dueMonth | smallint? | | 1–12 เฉพาะ YEARLY (D16) |
| mode | RecurringMode | | |
| deletedAt | timestamptz? | | soft delete |
 
### RecurringOccurrence
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| recurringItemId | uuid | FK → RecurringItem | |
| dueDate | date | | D2 / partial unique (`recurringItemId`, `dueDate`) WHERE deletedAt IS NULL (D12) |
| status | OccurrenceStatus | | default UPCOMING |
| transactionId | uuid? | UK, FK → Transaction | 1:0..1 |
| deletedAt | timestamptz? | | ใช้ตอนลบแม่แบบ (รอบ UPCOMING / OVERDUE) |
 
Index: (`status`, `dueDate`) สำหรับ cron / ไม่เก็บยอด เพราะดึงจากแม่แบบ (spec F2) / ไม่มี userId (D12)
 
### LineNotification
| Field | Type | Key | หมายเหตุ |
|---|---|---|---|
| id | uuid | PK | |
| occurrenceId | uuid | FK → RecurringOccurrence | unique (`occurrenceId`, `type`) (D6) |
| type | LineNotificationType | | |
| sentAt | timestamptz | | ไม่มี createdAt / updatedAt |
| | | | แถว = **"ส่งสำเร็จแล้ว หรือไม่ต้องส่ง"** (ส่งไม่สำเร็จไม่บันทึก) / "ไม่ต้องส่ง" = รอบ AUTO ที่ลงบัญชีในวันที่สร้างรายการประจำ insert AUTO_PAID ใน DB transaction เดียวกัน (D6, v2.20) |
 
---
 
## 4. ความสัมพันธ์ (สำหรับลากเส้น crow's foot)
 
| # | จาก (ฝั่ง 1) | ไป (ฝั่ง N) | FK | ปลายเส้นใน draw.io (ฝั่งจาก → ฝั่งไป) |
|---|---|---|---|---|
| 1 | User | RefreshToken | userId | `ERmandOne` → `ERzeroToMany` |
| 2 | User | Category | userId | `ERmandOne` → `ERoneToMany` (มีอย่างน้อย 2 คือ "ไม่ระบุหมวด") |
| 3 | User | PaymentChannel | userId | `ERmandOne` → `ERzeroToMany` |
| 4 | User | Transaction | userId | `ERmandOne` → `ERzeroToMany` |
| 5 | User | Receipt | userId | `ERmandOne` → `ERzeroToMany` |
| 6 | User | RecurringItem | userId | `ERmandOne` → `ERzeroToMany` |
| 7 | Category | Transaction | categoryId | `ERmandOne` → `ERzeroToMany` |
| 8 | Category | RecurringItem | categoryId | `ERmandOne` → `ERzeroToMany` |
| 9 | Category | Receipt | aiCategoryId | `ERzeroToOne` → `ERzeroToMany` |
| 10 | PaymentChannel | Transaction | paymentChannelId | `ERzeroToOne` → `ERzeroToMany` |
| 11 | PaymentChannel | RecurringItem | paymentChannelId | `ERzeroToOne` → `ERzeroToMany` |
| 12 | RecurringItem | RecurringOccurrence | recurringItemId | `ERmandOne` → `ERoneToMany` (สร้างรอบแรกพร้อมแม่แบบ) |
| 13 | RecurringOccurrence | Transaction | transactionId (อยู่ฝั่ง Occurrence) | `ERzeroToOne` ↔ `ERzeroToOne` |
| 14 | Receipt | Transaction | transactionId (อยู่ฝั่ง Receipt) | `ERzeroToOne` ↔ `ERzeroToOne` |
| 15 | RecurringOccurrence | LineNotification | occurrenceId | `ERmandOne` → `ERzeroToMany` |
 
**DefaultCategory ไม่มีเส้นเชื่อม** ให้ใส่ note ว่า "คัดลอกเป็น Category ตอนสมัคร (ไม่ใช่ FK) / คัดลอกเฉพาะที่ยังไม่ถูกลบ"
 
---
 
## 5. ทิปวาดใน draw.io
- **เปิด shape:** กด "+ More Shapes" ที่มุมซ้ายล่าง → ติ๊ก **Entity Relation** → ใช้ shape "Table" ที่มีแถว PK/FK
- **ปลายเส้น:** เลือกเส้น → Edit Style (Ctrl+E) → ใส่ `startArrow=ERmandOne;endArrow=ERzeroToMany;` ตามตารางข้อ 4
- **วางตำแหน่ง:** User ไว้บนสุด / Transaction ไว้กลาง / Category กับ PaymentChannel ไว้ซ้าย / Receipt กับ RecurringItem → RecurringOccurrence → LineNotification ไว้ขวา / RefreshToken กับ DefaultCategory ไว้มุม จะได้ไม่มีเส้นตัดกันมาก
- **กล่อง Notes:** ใส่ partial unique index (D7, D9, D12), CHECK (D16), "ทุก query กรอง `deletedAt IS NULL`", "วันตามปฏิทินเป็น `date` ส่วน timestamp อื่นเป็น `timestamptz` UTC" ไว้ในกล่องเดียว ผู้ตรวจจะเห็นว่าออกแบบเรื่องนี้มาแล้ว
- **ส่งงาน:** File → Export as → PDF / PNG และ save ไฟล์ `.drawio` ไว้ใน repo (เช่น `docs/er-diagram.drawio`) ตอน Phase 0
 
---
 
## 6. เทียบกับ spec v2.21 และ SRS (ตรวจ 9 Dec 2026)
- ✅ Entity ตาม spec ข้อ 5 ครบ 8 ตาราง (รวม LineNotification) + User + RefreshToken
- ✅ refresh token SHA-256 opaque (ข้อ 11) / ล็อกบัญชีและรีเซ็ตตัวนับ (ข้อ 11) / รหัส LINE (ข้อ 10 F2) / LineNotification "ส่งแล้วหรือไม่ต้องส่ง" + รอบ AUTO วันที่สร้าง (ข้อ 5, 10 F2)
- ✅ `deletedAt` ครบทุกตารางในข้อ 7 + DefaultCategory (SRS FR-80) / partial unique index ครบ 4 ตาราง + RecurringOccurrence / index (userId, date)
- ✅ ลบ/รวมหมวดจัดการ `Receipt.aiCategoryId` (ย้าย หรือ null ถ้าปลายทาง "ไม่ระบุหมวด") + หน้ายืนยันสลิปกรองค่าเริ่มต้นอีกชั้น (ข้อ 7, 10 F1) — กฎใน service ไม่เปลี่ยนโครงสร้างตาราง
- ✅ Relations ตรงกับข้อ 5 / Decimal(12,2) / `imageKey` ไม่ใช่ URL / `source` ครบ 5 ค่า + `importBatchId`
- ✅ status ของ Receipt และ RecurringOccurrence ตรงกับข้อ 6 และ SRS ข้อ 8
- ✅ ไม่ขัด SRS ที่อนุมัติแล้ว (D9 ใช้ soft delete ตาม FR-80, SRS 7.0 "เก็บ timestamp เป็น UTC" ไม่ขัดกับ D2 เพราะ `date` ไม่ใช่ timestamp, v2.20–v2.21 เป็นรายละเอียด implementation)
 
---
 
## 7. ผลเช็ค ER ที่วาด (draw.io) + Figma — 15 Dec 2026
> ไฟล์: Google Drive "ERD แอปบัญชีรายรับรายจ่าย" (.drawio) — **ยังไม่ส่งผู้ตรวจ** (ผู้ใช้ยืนยัน 15 Dec 2026) จึงแก้ไฟล์เดิมได้ / Figma: ภาพหน้าจอ 11 รูปใน project `Figma_img/` / อิง spec v2.27 / **ไม่ต้องแก้ spec และตารางในไฟล์นี้** — จุดที่ผิดอยู่ที่รูปใน draw.io
 
### 7.1 🔴 ที่ผิดในไฟล์แรก — ✅ แก้แล้วใน v2
| # | ตาราง | ปัญหา | แก้ |
|---|---|---|---|
| R1 | RecurringItem | **ขาด `name` และ `amount`** (Figma Add Recurring / Recurring / Record Payment ใช้ทั้งคู่) | เพิ่ม 2 แถวต่อจาก FK |
| R2 | RecurringOccurrence | มี `user_Id` (FK1) + เส้น User → RecurringOccurrence ซึ่งขัด D12 (ไม่มี userId) | ลบแถว + ลบเส้น (`rel-7`) |
| R3 | Receipt | มี `category_Id` (FK2) **ซ้ำ** กับ `ai_Category_Id` และเส้น Category → Receipt ต่ออยู่ที่ `category_Id` | ลบแถว `category_Id` / ใส่ FK ที่ `ai_Category_Id` / ย้ายปลายเส้น (`rel-10`) มาที่แถวนี้ |
| R4 | User | `locked_Until` ซ้ำ 2 แถว | ลบ 1 แถว |
 
### 7.2 🟡 ที่ควรแก้ในไฟล์แรก — ✅ แก้แล้วใน v2
| # | เรื่อง | แก้ |
|---|---|---|
| Y1 | ไม่มี UK กำกับ: User `email`, `lineUserId`, `lineLinkCode` / RefreshToken `tokenHash` / Receipt `transactionId` / RecurringOccurrence `transactionId` (2 ตัวหลังคือที่มาของ 1:0..1) | ใส่ "UK" หรือ "FK, UK" ในช่อง key |
| Y2 | ไม่มีคอลัมน์ชนิดข้อมูล (uuid, numeric(12,2), date, timestamptz, enum) | เพิ่มคอลัมน์ที่ 3 ตามข้อ 3 |
| Y3 | ไม่มีกล่อง Notes (partial unique D7/D9/D12, CHECK D16, กรอง `deletedAt`, `date` vs `timestamptz`, unique (`occurrenceId`, `type`)) | เพิ่มกล่องตามข้อ 5 |
| Y4 | User → Category ใช้ `ERzeroToMany` | เปลี่ยนเป็น `ERoneToMany` (ข้อ 4 #2) |
| Y5 | ชื่อ field ปน 2 แบบ (`password_Hash`, `sentAt`) | ใช้ camelCase ทั้งหมดให้ตรงกับข้อ 3 และ Prisma |
 
เส้นที่ถูกแล้ว: #1, #3–#15 ตามข้อ 4 (ใน draw.io วาดจากฝั่ง FK จึงสลับ start/end แต่ความหมายตรง)
 
**แก้แล้ว 15 Dec 2026:** Claude ทำไฟล์ใหม่ `ERD แอปบัญชีรายรับรายจ่าย v2.drawio` แก้ R1–R4 + Y1–Y5 ครบ (ไฟล์เดิมใน Drive ไม่แตะ — ผู้ใช้เปิดเทียบเอง) / ตารางกว้าง 360 px (key 60 / ชื่อ 170 / ชนิด 130) จึงขยับคอลัมน์ตารางและจุดหักเส้นตาม / Receipt ย้าย `aiCategoryId` ขึ้นไปเป็น FK2 / กล่อง Notes อยู่ใต้ LineNotification
 
### 7.3 Figma vs ER
- frame ครบตาม session-guide 6.2 (รวม P24–P29 และ 5 frame Admin Default Categories) / ไม่มี frame ขาด
- ทุกข้อมูลบนจอมีที่เก็บใน ERD (ข้อ 3) — ยกเว้น R1 ที่รูป draw.io ขาด
- 🔍 เดิมใน er-figma-check-guide: แหล่งที่มาใน Transaction Detail → ใช้ `Transaction.source` (มีอยู่แล้ว) + relation 13, 14 สำหรับลิงก์
- การตัดสินใจหลัง ER ยืนยัน (spec v2.22–v2.27, session-guide 6.4) ไม่ต้องเพิ่ม field
- ⚪ Dashboard widget D แสดง "สลิปโอนเงิน · KBank" — ชื่อธนาคารไม่มี field (spec มีแค่ `aiMerchant`) → **ผู้ใช้เลือก ก (15 Dec 2026): แก้ Figma เป็น "สลิป · {aiMerchant}" (ไม่มี → "—") / ไม่แก้ ER / spec**
 