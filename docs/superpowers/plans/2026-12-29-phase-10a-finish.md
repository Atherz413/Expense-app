# Phase 10A — ของที่ต้องมีก่อนส่ง — แผน

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **สถานะ: ผู้ใช้อนุมัติแบบลดขอบเขต (29 Dec 2026)** ส่งโค้ดและสอบ 4 Jan 2027 จึงทำเฉพาะ Task 0, 1, 2, 5, 6, 7
> Task 3 (รหัสเชิญ) และ Task 4 (รอ api ตื่น) ย้ายไปเป็น Task 0A และ 0B ของ 10B เพราะจำเป็นเฉพาะตอน deploy แต่แก้โค้ด login / เลข task ที่เหลือคงเดิม
> **คำตอบ:** Q1–Q10 = ก (Q1–Q5 ใช้ตอน 10B) / D1, D3–D6 รับ / D2 รับเฉพาะ login และสมัคร / S1, S2 อนุญาต
> **วิธีลงมือ:** Native ใน session เดียว commit ในเครื่องแยกตาม task / หยุดก่อน push / sub-agent ใหม่ตรวจความปลอดภัยทั้ง branch ตอนจบ
> branch `feat/phase-10a-finish` จาก `origin/main` (`1e1d456`) / แผน deploy อยู่ใน [phase-10b-deploy](2026-12-29-phase-10b-deploy.md)

**เป้าหมาย:** ปิดทุกช่องที่ผู้ตรวจจะดูก่อนส่ง 4 Jan 2027

**สถาปัตยกรรม:** Swagger มี test กลางที่ไล่ทุก endpoint / `GET /health` ไม่ขึ้นกับ module อื่น / หน้า 404 ใช้ component เดิม

**Tech Stack:** ของเดิมทั้งหมด (Next.js 16.5.2, NestJS 12.7, Prisma 7.10.1, Zod 4, Vitest, Jest) ไม่เพิ่ม package

**Spec:** `docs/project-spec.md` v2.67 (Task 0 แก้เป็น v2.68) / SRS 0.3 / `docs/requirements.md`

**ไม่ทำใน 10A และ 10B:** History จำตัวกรอง, เลือกสลิปหลายใบ, import, บันทึกผ่านแชท LINE (คงใน spec เป็นงานหลังส่ง) / อัปเกรด Prisma 8 (ออก stable 8.0.1 แล้ว แต่ spec ล็อก 7)

## Global Constraints

- repo เป็น public: ห้ามมี secret, รหัสเชิญ, อีเมล ADMIN จริง, connection string หรือข้อมูลจริงในโค้ด เอกสาร ภาพ และ PR
- ห้ามเปิด พิมพ์ หรือแก้ `apps/api/.env` / ห้ามแก้ SRS, ER, Figma ที่ส่งแล้ว / ขออนุญาตก่อนแก้ `docs/design-system.md` และ `docs/session-guide.md`
- test ห้ามเรียก R2, Claude หรือ LINE จริง
- ลิมิตเดิมห้ามเปลี่ยน: ทั่วไป 100 ครั้ง/นาที/IP, login + sign-up รวมกัน 10 (NFR-13)
- ข้อความบนจอเป็นภาษาไทย สีและฟอนต์ใช้ token เท่านั้น error ของช่องอยู่ใต้ช่อง
- commit แบบ Conventional Commits / ถามก่อน push / PR ที่มี UI แนบภาพ 360 px

## Review Focus

1. **`/health` เปิดให้ทุกคนเรียกโดยไม่นับลิมิต** → ต้องไม่แตะ DB และไม่บอกข้อมูลภายใน (Task 1)
2. **ตัวอย่างใน Swagger ถูกกด Execute ตรงๆ** → ต้องไม่มีข้อมูลจริง และ body ตัวอย่างต้องผ่านการตรวจของ api เอง (Task 1)
3. **ผู้ที่ login เป็น ADMIN เปิด URL ผิด** → ปุ่มกลับหน้าแรกพาไป `/admin` ไม่ใช่หน้าของ USER (Task 5)
4. **ผู้ตรวจ clone แล้วรันโดยไม่มี key ของ R2, Claude, LINE** → เปิดและใช้ส่วนอื่นได้ครบ (Task 6)
5. **logout ตอน api ล่ม** → cookie ต้องถูกล้าง (Task 2)

---

## 1. คำถามที่ต้องตัดสิน

ผู้ใช้ตอบ ก ทุกข้อแล้ว / คำถามเรื่อง deploy (R1–R8) อยู่ในแผน 10B

| # | เรื่อง | ก (แนะนำ) | ข |
|---|---|---|---|
| **Q1** | เว็บรู้ได้อย่างไรว่าต้องแสดงช่องรหัสเชิญ | env ฝั่ง server ของ web `SIGN_UP_INVITE_REQUIRED=true` (ไม่ใช่ตัวรหัส) ช่องขึ้นทันทีแม้ api หลับ / ถ้าลืมตั้ง api จะตอบว่าต้องใช้รหัส แล้วช่องโผล่เอง | เพิ่ม endpoint ให้เว็บถาม api ตั้งค่าที่เดียว แต่ช่วง api หลับ หน้าสมัครต้องรอราว 1 นาทีก่อนรู้ว่าจะแสดงช่องไหม |
| **Q2** | ข้อความใต้ช่องและสถานะ | ไม่กรอก → 400 "กรุณากรอกรหัสเชิญ" / ผิด → 400 "รหัสเชิญไม่ถูกต้อง" เหมือน error ของช่องอื่น | รหัสผิดตอบ 403 แยกจากข้อมูลผิด แต่ต้องแก้ตัวช่วย error ใต้ช่องที่รองรับแค่ 400 และ 409 |
| **Q3** | หน้าตาช่องรหัสเชิญ (ไม่มีใน Stitch) | ช่องกรอกมาตรฐาน **ใต้รหัสผ่าน** ชื่อ "รหัสเชิญ" คำช่วย "ขอรหัสได้จากเจ้าของแอป" | ไว้**บนสุด**ของฟอร์ม คนไม่มีรหัสรู้ก่อนกรอก แต่คนมีรหัสเจอช่องแปลกก่อนชื่อ |
| **Q4** | ความยาวรหัสเชิญ | อย่างน้อย 12 ตัว ตัวพิมพ์มีผล ตัดช่องว่างหัวท้าย / สั้นกว่านี้ api ไม่ยอมเปิด | ไม่บังคับ ตั้งรหัสง่ายๆ ได้ แต่เดาได้ง่ายขึ้น |
| **Q5** | ระหว่างรอ api ตื่น | รอเกิน 5 วินาทีขึ้นกล่องด้านบนจอ "กำลังเปิดเซิร์ฟเวอร์ อาจใช้เวลาราว 1 นาที" รอสูงสุด 90 วินาที แล้วเป็น "เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่" | หน้าเต็มจอพร้อมมาสคอต เด่นกว่า แต่เป็นหน้าใหม่ที่ไม่มีแบบ |
| **Q6** | endpoint เช็คว่า api เปิด | `GET /health` ตอบ `{"status":"ok"}` **ไม่นับในลิมิต 100** เพราะระหว่างรอ เว็บถามทุก 2 วินาที | นับในลิมิต ตรง NFR-13 ตามตัวอักษร แต่ช่วงรอกินลิมิตที่ใช้ร่วมกันของ server เว็บ |
| **Q7** | หน้า 404 (ไม่มีใน Stitch) | ใช้ component เดิมของหน้าว่าง: ไอคอนค้นหาไม่พบ "ไม่พบหน้านี้" / "ลิงก์อาจไม่ถูกต้อง หรือหน้านี้ถูกลบไปแล้ว" / ปุ่มหลัก "กลับหน้าแรก" | เหมือนกันแต่ใช้มาสคอตแทนไอคอน (design-system ให้มาสคอตอยู่แค่ header) |
| **Q8** | `pnpm audit` high 2 ข้อ (ข้อ 3) | บังคับรุ่นที่แก้แล้วด้วย `overrides` ถ้า migrate / seed / generate ผ่านครบ ไม่ผ่านก็ถอนแล้วจดเหตุผล | ไม่แก้ จดใน README ว่าไม่กระทบตอนรันจริง ผู้ตรวจที่รัน audit จะเห็น high 2 |
| **Q9** | test เส้นทาง Auth ฝั่งเว็บ (ข้อ 3.2) | test server action จริงกับ api ปลอม เร็วและไม่เพิ่ม package | e2e ผ่านเบราว์เซอร์ครบทั้งเว็บ api และ DB ใกล้ของจริงที่สุด แต่ CI นานขึ้นและต้องดูแลเพิ่ม |
| **Q10** | งานเพดานรวมของ LINE (เดารหัสผูก, โควต้า reply) ที่ค้างใน spec ข้อ 13 | ย้ายไปหลังส่ง เพราะมีรหัสเชิญแล้วคนนอกสมัครไม่ได้ | ทำก่อน deploy |

### รายละเอียดเล็ก (ตอบ "รับทั้งหมด" ได้)

| # | เรื่อง | ค่า |
|---|---|---|
| D1 | ชื่อ env ของ api | `SIGN_UP_INVITE_CODE` ค่าว่าง = ไม่ใช้รหัสเชิญ |
| D2 | คำขอ login / สมัคร หลัง api ตื่น (10B) | รอได้ 30 วินาที (เดิม 10) เพราะ CPU 0.1 ทำงานช้าช่วงเพิ่งเปิด / ต่ออายุ token และ logout **คง 10 วินาที** |
| D3 | Axios 10 วินาที, อัปโหลดสลิป 60 วินาที | คงเดิม เวลารอ api ตื่นเกิดก่อนเริ่มนับ (แผน 10B ข้อ 2.1) |
| D4 | logout ตอน api หลับ | คงเดิม: cookie ถูกล้างเสมอ แต่ session ฝั่ง api อยู่จนหมดอายุ (จดเป็นข้อจำกัดตอน 10B) |
| D5 | 429 ใน Swagger | ใส่ทุก endpoint ที่นับลิมิต ยกเว้น webhook และ `/health` |
| D6 | parameter ที่ตั้งใจไม่ใส่ตัวอย่าง (เช่น `month`) | คงไว้ เพราะ Swagger จะเติมค่าให้เองแล้วผลค้นหาแคบลง ใช้คำอธิบายแทน |

### ขออนุญาตแก้เอกสาร

| # | ไฟล์ | แก้อะไร |
|---|---|---|
| S1 | `docs/session-guide.md` ข้อ 1.1 | รอบนี้เพิ่มเฉพาะ **NFR-13** "`GET /health` ไม่นับ" / แถว **FR-01** เรื่องรหัสเชิญใส่ตอน 10B |
| S2 | `docs/design-system.md` | รอบนี้เพิ่มเฉพาะหน้า 404 (Q7) / ช่องรหัสเชิญและกล่องรอ api ตื่นใส่ตอน 10B |

---

## 2. ข้อกำหนดผู้ตรวจ → หลักฐาน → ครบหรือขาด

ไล่จาก `docs/requirements.md` ทุกข้อ

### ข้อ 1 วัตถุประสงค์

| ด้าน | หลักฐาน | สถานะ |
|---|---|---|
| โครงสร้างระบบ | `apps/web`, `apps/api`, `packages/shared` แยก module ตาม domain ใน `apps/api/src/app.module.ts` | ครบ (คำอธิบายใน `README.md`, Task 6) |
| การจัดการข้อมูล | `apps/api/src/transaction`, `category`, `payment-channel`, `recurring`, `receipt` | ครบ |
| ความปลอดภัยเบื้องต้น | `apps/api/src/app.setup.ts` (Helmet, CORS), `common/throttling.ts`, `auth/password.ts`, `auth/refresh-token.service.ts` | ครบ / รหัสเชิญเพิ่มใน 10B |
| การออกแบบ API | REST ทุก resource, รูปแบบ error เดียวใน `common/api-exception.filter.ts` | ครบ |
| การออกแบบฐานข้อมูล | `apps/api/prisma/schema.prisma`, `docs/erd.md` | ครบ |
| ตรวจข้อมูลนำเข้า | `packages/shared/src/*.schema.ts` ใช้ชุดเดียวกันทั้งเว็บและ api | ครบ |
| จัดการข้อผิดพลาด | `api-exception.filter.ts`, `components/common/error-state.tsx`, `components/ui/toast.tsx` | ครบ (หน้า 404 ภาษาไทย `apps/web/app/not-found.tsx`, Task 5) |
| สิทธิ์ผู้ใช้ | `auth/jwt-auth.guard.ts`, `auth/roles.guard.ts`, ของคนอื่นได้ 404 | ครบ |
| ประสบการณ์ผู้ใช้ | loading / empty / error ทุกหน้า, dialog ยืนยันลบ | ครบ / ข้อความระหว่าง api ตื่นเพิ่มใน 10B พร้อม deploy |
| รองรับทุกอุปกรณ์ | `apps/web/test/layout/no-horizontal-overflow.layout.test.tsx` (360 px) | ครบ |
| คุณภาพโค้ด | ESLint, Prettier, TypeScript, `.github/workflows/ci.yml` | ครบ (คำเตือนใน unit test แก้แล้ว, Task 2) |
| Git | Conventional Commits, PR ทุก phase บน GitHub | ครบ |
| เอกสาร | `README.md`, `docs/` | ครบ (Task 6) |

### ข้อ 2 Tech stack

| ข้อกำหนด | หลักฐาน | สถานะ |
|---|---|---|
| Next.js / Tailwind / shadcn/ui | `apps/web/package.json`, `apps/web/components/ui/` | ครบ |
| React Hook Form + Zod | `apps/web/components/forms/use-submit-form.ts` | ครบ |
| Data fetching | TanStack Query + Axios: `components/query-provider.tsx`, `lib/api/client.ts` | ครบ |
| NestJS | `apps/api/src/main.ts` | ครบ |
| PostgreSQL ("PostgreSQL , MongoDB") | `docker-compose.yml` ใช้ PostgreSQL ตัวเดียวตามที่ spec ข้อ 3 ตัดสินไว้ | ครบ |
| Prisma | `apps/api/prisma/` | ครบ |
| JWT + Auth.js | `apps/api/src/auth/access-token.service.ts`, `apps/web/lib/auth/auth.ts` | ครบ |
| Swagger | `/docs` จาก `app.setup.ts` | ครบ (Task 1) |
| Jest, Vitest | `apps/api/jest.db.config.mjs`, `apps/web/vitest.config.ts` | ครบ (เพิ่ม `apps/web/lib/auth/actions.test.ts`, Task 2) |
| Git + GitHub | repo นี้ | ครบ |

### ข้อ 3 Requirements

| ข้อกำหนด | หลักฐาน | สถานะ |
|---|---|---|
| 3.1 สมัคร, login | `apps/api/src/auth/auth.controller.ts`, `apps/web/app/(guest)/` | ครบ |
| 3.1 Token | access token 15 นาที + refresh token หมุนได้ 7 วัน | ครบ |
| 3.1 Protected routes | `apps/web/proxy.ts` + guard ของ api | ครบ |
| 3.1 อย่างน้อย 2 role | USER, ADMIN: `apps/web/app/admin`, `apps/api/src/admin` | ครบ |
| 3.2 CRUD + แก้ไข/ลบ | หมวด, ช่องทางจ่าย, รายการ, รายการประจำ, หมวดตั้งต้น | ครบ |
| 3.2 จัดการข้อมูลที่เกี่ยวข้องตอนลบ | soft delete (`deletedAt`) และย้ายรายการตอนลบหมวด spec ข้อ 7 | ครบ |
| 3.2 Pagination | ประวัติ, สลิป, รายการประจำ, ผู้ใช้: `apps/api/src/common/pagination.ts` | ครบ |
| 3.2 อย่างน้อย 2 entity สัมพันธ์กัน ครอบคลุม flow | spec ข้อ 5, 6.3 | ครบ |
| 3.2 Status ตาม flow | Receipt, RecurringOccurrence spec ข้อ 6 | ครบ |
| 3.3 อย่างน้อย 2 ฟีเจอร์หลัก | สแกนสลิป (อัปโหลดไฟล์), รายการประจำ, ค้นหา/กรอง + สรุปภาพรวม | ครบ |
| 3.4 Third-party 3 ประเภท | R2 `apps/api/src/storage` / Claude `apps/api/src/ai` / LINE `apps/api/src/line` | ครบ (เงื่อนไข "ไม่อยู่ในเนื้อหาเรียน" ผู้ใช้เป็นคนยืนยัน) |

**สรุป:** ครบทุกข้อหลังจบ 10A (ตอนเขียนแผนขาด README, บางช่องใน Swagger และหน้า 404)

---

## 3. ผลตรวจก่อนเขียนแผน (29 Dec 2026)

### 3.1 Swagger 53 endpoint

ส่วนที่ครบ: ทุก endpoint ที่ต้อง login ระบุ bearer แล้ว และตัวอย่างไม่มีข้อมูลจริง ส่วนที่ขาด:

| ขาด | ที่ไหน |
|---|---|
| 429 | ทุก endpoint ยกเว้นสมัคร, login, `POST /receipts` |
| 400 | `/auth/refresh`, `/auth/logout` |
| ตัวอย่าง body | auth 4 ตัว, เพิ่ม/แก้ หมวด, ช่องทาง, หมวดตั้งต้น, `POST /receipts` |
| ตัวอย่าง response | session 3 ตัว, `/auth/me`, การใช้งานของหมวด, badge, สถิติ admin |
| schema ของ body | `POST /line/webhook` |

### 3.2 Test เทียบ FR

FR-10–14, 20–23, 30–33, 40–45, 50–58, 60–62, 70–72, 80–83, 90, 91 มี test ครบ ไม่เติม ที่ขาดจริง:

| FR | มีแล้ว | ขาด |
|---|---|---|
| FR-01, FR-02, FR-04 | api ผ่าน HTTP + DB จริง, ฟอร์มที่ใช้ action ปลอม | server action จริง (`lib/auth/actions.ts` → `auth.ts`): การตั้ง cookie, พา ADMIN กับ USER ไปคนละหน้า, logout ล้าง cookie แม้ api ล่ม |

### 3.3 คำเตือน "A worker process has failed to exit gracefully"

ต้นเหตุคือ test ไม่ใช่โค้ดจริง: `receipt-file.interceptor.spec.ts` เปิด request ปลอมแล้วไม่ปิด ตัวจับเวลา 60 วินาทีใน interceptor จึงค้าง ลองปิดทุก request หลังจบแต่ละ test แล้วตัวที่ค้างหายไป

### 3.4 `pnpm audit` ระดับ high

| package | ช่องโหว่ | กระทบตอนรันจริงไหม | แก้ |
|---|---|---|---|
| `effect` 3.20.0 | ReDoS [GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw) | **ไม่** มากับคำสั่ง `prisma` ที่ใช้ตอนพัฒนา | ≥ 3.22.1 |
| `mysql2` 3.24.4 | SQL injection [GHSA-f763-mv98-7rv9](https://github.com/advisories/GHSA-f763-mv98-7rv9) | **ไม่** เราไม่ใช้ MySQL | ≥ 3.25.0 |

หลักฐาน: `pnpm audit --prod` ได้ 0 และเปิด api จริงแล้วไม่มี package ทั้งสองถูกโหลด / Prisma 7.10.1 เป็นรุ่นล่าสุดของสาย 7 แล้ว จึงรออัปเกรดปกติไม่ได้

## 4. Tasks

### Task 0: แก้ spec เป็น v2.68

**Files:** Modify `docs/project-spec.md`, `docs/spec-changelog.md`, `docs/session-guide.md` (S1), `docs/design-system.md` (S2)

- [ ] **Step 1:** แก้ตามตาราง

| ข้อ | แก้เป็น |
|---|---|
| หัวไฟล์ | v2.68 |
| 3 แถว Deploy | การตัดสินใจทั้งหมด ระบุว่า "ยังไม่ทำ ทำใน 10B" / ปลุกวันละ 2 ครั้ง 09:05 และ 09:10 |
| 11, 11.1 | รหัสเชิญและการรอ api ตื่น ระบุว่า "ยังไม่ทำ ทำใน 10B" / `GET /health` และหน้า 404 ทำใน 10A |
| 13 | ติ๊ก Phase 9 (PR #18) / แยก 10A ก่อนส่ง, 10B หลังสอบ (รวมรหัสเชิญและการรอ api ตื่น) และงานหลังส่ง / คงข้อเช็คประกาศ Reply API ก่อน 1 Feb 2027 |
| 16 | กำหนดส่งโค้ดและสอบ 4 Jan 2027 / ลบคำถามเรื่อง deploy และการเปิดให้สมัครที่ตอบแล้ว |

- [ ] **Step 2:** เพิ่ม 1 บรรทัดบนสุดของ changelog วันที่ 29 Dec 2026
- [ ] **Step 3:** Run `grep -n "v2.6[78]" docs/project-spec.md docs/spec-changelog.md` Expected: หัวไฟล์เป็น v2.68 และแถวบนสุดของ changelog เป็น v2.68 แล้ว commit `docs(spec): v2.68 deploy targets, invite code and phase 10 split`

### Task 1: Swagger ครบ + `GET /health`

**Files:**
- Create: `apps/api/src/health/health.controller.ts`, `apps/api/test/swagger.db-spec.ts`, `apps/api/test/health.db-spec.ts`
- Modify: `apps/api/src/app.module.ts`, `apps/api/src/common/api-docs.ts`, controller ที่ขาดตามข้อ 3.1, `packages/shared/src/{auth,category,payment-channel,admin,receipt,dashboard}.schema.ts`

**Interfaces:**
- Produces: `HealthController.check(): { status: 'ok' }` ที่ `GET /health` → 200 `{ status: 'ok' }`, `Cache-Control: no-store`, ไม่ต้อง login, ไม่นับลิมิต (Q6 = ก)

- [ ] **Step 1:** เขียน test ที่ยังไม่ผ่าน

```ts
// swagger.db-spec.ts: วนทุก operation ใน /docs-json
test.each(operations)('%s %s is fully documented', (method, path, operation) => {
  expect(operation.summary).toBeTruthy();
  expect(hasSuccessResponse(operation)).toBe(true);
  if (!PUBLIC.has(path)) expect(operation.security).toEqual([{ bearer: [] }]);
  if (!NOT_LIMITED.has(path)) expect(operation.responses).toHaveProperty('429');
  if (operation.requestBody) {
    expect(operation.responses).toHaveProperty('400');
    expect(hasExample(operation.requestBody)).toBe(true);
  }
  expect(hasExampleInJsonResponse(operation)).toBe(true); // ข้าม 204
});
test('examples contain no real data', () => {
  // อีเมลทุกตัวใน doc ลงท้าย @example.com
  expect(emailsIn(document).every((email) => email.endsWith('@example.com'))).toBe(true);
});

// health.db-spec.ts
test('answers without login and tells nothing else', async () => {
  const response = await get('/health').expect(200);
  expect(response.body).toEqual({ status: 'ok' });
  expect(response.headers['cache-control']).toBe('no-store');
});
test('does not touch the database', async () => {
  // สร้างแอปที่มีแค่ HealthController ไม่มี PrismaModule ถ้าวันหนึ่งใช้ DB แอปนี้จะเปิดไม่ขึ้น
  const module = await Test.createTestingModule({ controllers: [HealthController] }).compile();
  expect(module.get(HealthController).check()).toEqual({ status: 'ok' });
});
test('is not rate limited', async () => {
  for (let i = 0; i < 105; i++) await get('/health', SAME_IP).expect(200);
});
```

`PUBLIC` = auth 4 ตัว, `/line/webhook`, `/health` / `NOT_LIMITED` = `/line/webhook`, `/health` / `hasExample` ยอมรับ `example` ที่ระดับ schema หรือครบทุก field ที่บังคับ

- [ ] **Step 2:** Run `pnpm --filter @expense/api test:db swagger health` Expected: FAIL ตามรายการในข้อ 3.1 และ `/health` ได้ 404
- [ ] **Step 3:** สร้าง `HealthController` ด้วย `@Public()` + `@SkipThrottle({ general: true, auth: true })` ไม่ inject อะไรเลย
- [ ] **Step 4:** เพิ่ม 429 ใน `USER_ENDPOINT_ERRORS` และ `ADMIN_ENDPOINT_ERRORS` / เพิ่ม 400 กับ 429 ให้ refresh, logout, me / ตัวอย่างใส่ด้วย `.meta({ example })` ใน schema ร่วม ใช้ "มิน", `min@example.com`, `Example1`, token เป็น `"<access token>"`, `"<refresh token>"` / webhook ประกาศ body ด้วย `ApiBody` พร้อม `events: []`
- [ ] **Step 5:** Run คำสั่งเดิม + `test:db auth foundation receipt-upload` Expected: PASS
- [ ] **Step 6:** Commit `feat(api): health endpoint and complete Swagger docs`

### Task 2: Test ที่ขาด + คำเตือน worker

**Files:**
- Modify: `apps/api/src/receipt/receipt-file.interceptor.spec.ts`
- Create: `apps/web/lib/auth/actions.test.ts`

- [ ] **Step 1:** แก้ spec ของ interceptor: `fakeRequest` จดทุก request ที่สร้าง, `afterEach` สั่ง `destroy()` ทุกตัว และ promise ที่ยังค้างต้องมีคนรับ error (ไม่งั้นได้ `Request closed` แบบไม่มีคนจับ)
- [ ] **Step 2:** Run `pnpm --filter @expense/api test:unit` 2 รอบ Expected: 13 suites ผ่าน และ**ไม่มี** "failed to exit gracefully" ทั้งสองรอบ
- [ ] **Step 3:** เขียน `actions.test.ts` (`@vitest-environment node`, ปลอม `fetch` กับ `next/headers` แบบเดียวกับ `app/api/session/route.test.ts`, ใช้ `auth.ts` จริง / ถ้า Vitest หา `next/server` จาก `next-auth` ไม่เจอ ให้เพิ่ม `next-auth` ใน `server.deps.inline` ของ `vitest.config.ts`)

```ts
test('login stores an httpOnly cookie and sends a USER home', …
  expect(result).toEqual({ ok: true, redirectTo: '/home' });
  expect(cookie.options.httpOnly).toBe(true);
test('login sends an ADMIN to /admin', … redirectTo: '/admin'
test('a used email comes back under the email field', …
  expect(result).toMatchObject({ ok: false, details: [{ path: 'email' }] });
  expect(cookieJar.size).toBe(0);
test('logout clears the cookie even when the api is down', …
  expect(cookieJar.has(SESSION_COOKIE.name)).toBe(false);
```

- [ ] **Step 4:** Run `pnpm --filter @expense/web test actions` Expected: PASS โดยไม่แก้โค้ดจริง ถ้าไม่ผ่านแปลว่าเจอบั๊ก ให้หยุดรายงาน / ลองสลับ `redirectTo` ในโค้ดชั่วคราวเพื่อยืนยันว่า test จับได้ แล้วคืนค่า
- [ ] **Step 5:** Commit `test: cover the web auth actions and close open handles`

### Task 5: หน้า 404

**Files:** Create `apps/web/app/not-found.tsx`, `apps/web/app/not-found.test.tsx` / Modify `apps/web/test/layout/no-horizontal-overflow.layout.test.tsx`

- [ ] **Step 1:** test: มีหัวข้อ "ไม่พบหน้านี้" และลิงก์ "กลับหน้าแรก" ไปที่ `/` / เพิ่มหน้านี้ใน test ไม่ล้นจอ 360 px
- [ ] **Step 2:** Run `pnpm --filter @expense/web test not-found` Expected: FAIL (ยังไม่มีไฟล์)
- [ ] **Step 3:** ใช้ `EmptyState` + `ButtonLink` เดิม ข้อความตาม Q7, `metadata.title` = "ไม่พบหน้านี้" ลิงก์ `/` ใช้ได้ทุก role เพราะ `proxy.ts` พาไปหน้าแรกของแต่ละ role
- [ ] **Step 4:** Run test เดิม Expected: PASS / เปิดจริงขณะ login ที่ `/ไม่มีหน้านี้` Expected: สถานะ 404 หน้าไทย กดปุ่มแล้วถึง Home (ผู้ที่ยังไม่ login จะถูกพาไป `/login` ตามกฎเดิม) / ถ่ายภาพ 360 px
- [ ] **Step 5:** Commit `feat(web): Thai not-found page`

### Task 6: README + audit

**Files:** Modify `README.md`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`

- [ ] **Step 1:** (Q8 = ก) เพิ่ม `overrides` ใน `pnpm-workspace.yaml`: `effect: 3.22.6`, `mysql2: 3.27.0` พร้อมคอมเมนต์ลิงก์ advisory และ "ลบเมื่อ Prisma อัปเดตเอง"
- [ ] **Step 2:** ตรวจกับฐานข้อมูลเปล่าชั่วคราวใน container แยก (ไม่ใช่ `expense-app-db-1`): `prisma generate`, `migrate deploy`, `db seed` 2 รอบ แล้ว `migrate dev` Expected: ผ่านครบ และไม่สร้าง migration ใหม่หรือ drop index / `pnpm audit --audit-level high` Expected: high 0 / ไม่ผ่านรอบแรกให้ถอนและจดเหตุผล ไม่ไล่แก้ต่อ
- [ ] **Step 3:** เขียน README ตามหัวข้อนี้ อธิบายเฉพาะสิ่งที่มีในโค้ดแล้ว ไม่พูดถึงรหัสเชิญและการรอ api ตื่น

| หัวข้อ | เนื้อหา |
|---|---|
| ภาพรวม | ฟีเจอร์หลัก, 2 role, ภาพหน้าจอจาก `docs/screenshots` ที่ไม่มีข้อมูลจริง |
| สถาปัตยกรรม | แผนภาพ Mermaid: เบราว์เซอร์ → Next (ถือ session) → NestJS → PostgreSQL และ R2, Claude, LINE / ใครออก token |
| เริ่มจาก clone ใหม่ | คำสั่งเดิม + คำสั่งสร้าง secret |
| env ทุกตัว | 3 ตาราง (root, api, web): ชื่อ, บังคับไหม, เอามาจากไหน |
| ขาด key แล้วเกิดอะไร | ตารางด้านล่าง |
| ติดตั้งบนมือถือ | iPhone (Safari → แชร์ → เพิ่มไปยังหน้าจอโฮม) และ Android ทำ**จากหน้าเข้าสู่ระบบตอนยังไม่ login** แล้ว login ในแอปอีกครั้ง |
| Test | คำสั่งทั้งหมด และ `expense_test` ถูกล้างทุกครั้ง |
| ข้อจำกัดที่รู้ | ยังไม่ได้ deploy (เป็นขั้นถัดไป), ลิงก์จาก LINE เปิดใน Safari, ใช้ offline ไม่ได้, เพดานเงิน Claude และโควต้า LINE ใช้ร่วมกัน |

| ขาด | ใช้ไม่ได้ | ยังใช้ได้ |
|---|---|---|
| R2 ตัวใดตัวหนึ่ง | อัปโหลดและดูรูปสลิป | บันทึกเองและส่วนอื่นทั้งหมด |
| `ANTHROPIC_API_KEY` | อ่านสลิปอัตโนมัติ | อัปโหลดแล้วกรอกเอง |
| LINE ตัวใดตัวหนึ่ง | ผูก LINE และแจ้งเตือน | รายการประจำและป้ายเตือนในแอป |
| secret, `DATABASE_URL`, `WEB_ORIGIN` | api ไม่เปิด และบอกชื่อตัวแปรที่ขาด | — |

- [ ] **Step 4:** ทดสอบ README ตามตัวอักษรจาก clone ใหม่ในโฟลเดอร์ชั่วคราว ใช้ `DB_PORT` และ port ของเว็บกับ api ที่ว่าง และตั้ง `COMPOSE_PROJECT_NAME` แยก Expected: สมัครและ login ได้โดยไม่มี key ของ R2, Claude, LINE / ลบเฉพาะ container และโฟลเดอร์ที่สร้างเอง
- [ ] **Step 5:** ไล่ชื่อ env ใน README เทียบ `.env.example` ทั้ง 3 ไฟล์ Expected: ตรงกันทุกตัว แล้ว commit `docs: complete README` และ `chore: patch audit findings in Prisma tooling` แยกกัน

### Task 7: ตรวจรวม

- [ ] **Step 1:** รันพร้อมกันได้: `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm dedupe --check` แล้วตามด้วย `pnpm test`, `pnpm test:layout`, `pnpm build` Expected: ผ่านครบ ไม่มีคำเตือน worker
- [ ] **Step 2:** ค้น diff ทั้ง branch หา secret, อีเมลจริง, connection string Expected: ไม่เจอ
- [ ] **Step 3:** ไล่ session-guide ข้อ 4 และอัปเดตสถานะในตารางข้อ 2 ของแผนนี้
- [ ] **Step 4:** sub-agent ใหม่ตรวจความปลอดภัยทั้ง branch, เปิดโค้ดยืนยันทุกข้อ แล้วรายงานเป็นภาษาไทย
- [ ] **Step 5:** **หยุดรอผู้ใช้ตรวจ** หลังอนุญาตจึง push และเปิด PR พร้อมภาพ 360 px ของหน้า 404 (จดว่าไม่มี Stitch frame) / ห้าม merge ถ้า CI ไม่ผ่าน
