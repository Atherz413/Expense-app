# Phase 10B — Deploy — แผน

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. ทำกับผู้ใช้ทีละขั้น หยุดรอทุกครั้งที่ขั้นเป็นของผู้ใช้ Steps use checkbox (`- [ ]`) syntax for tracking.

> **สถานะ: อนุมัติแล้ว แต่เริ่มหลังสอบ 4 Jan 2027** ห้ามเริ่มก่อนผู้ใช้สั่ง
> **คำตอบ:** R1, R2, R4, R6, R7, R8 = ก / R3 = งานเดียวที่รันทั้ง 09:05 และ 09:10 / R5 = ใช้ ruleset ที่มีอยู่แล้ว / Q1–Q5 ในแผน 10A = ก
> เริ่มหลัง 10A merge แล้ว / branch `feat/phase-10b-deploy` จาก main ล่าสุด
> ข้อมูลจากเอกสารทางการในแผนนี้เช็ค 29 Dec 2026 ทั้งหมด ถ้าเริ่มทำห่างจากนี้เกิน 2 สัปดาห์ให้เช็คซ้ำ

**เป้าหมาย:** เปิดแอปให้ใช้จริงบน Vercel Hobby + Render Free + Neon Free โดยข้อมูลไม่หาย ย้อนกลับได้ และพิสูจน์ความปลอดภัยจากของจริง

**สถาปัตยกรรม:** เบราว์เซอร์ → Next บน Vercel → NestJS บน Render → Postgres บน Neon ทั้งหมดอยู่สิงคโปร์ / migration รันจากเครื่องผู้ใช้ เพราะ Render Free ไม่มี pre-deploy command และ shell / ตัวปลุกภายนอกเรียก `GET /health` เวลา 09:05 และ 09:10

**Tech Stack:** Node 24 (`.nvmrc`), pnpm 12.10.1, Postgres 18

**Spec:** `docs/project-spec.md` ข้อ 3, 9, 10 F2, 11, 13 (v2.68 หลัง 10A)

## Global Constraints

- ค่าจริงทุกตัวผู้ใช้วางในหน้าเว็บของบริการเอง **ห้ามส่งในแชท** ห้ามอยู่ในโค้ด เอกสาร ภาพ หรือ PR
- secret ของ production สร้างใหม่ทั้งหมด ห้ามใช้ซ้ำกับในเครื่อง
- ห้ามเปลี่ยนลิมิต 100 ครั้งต่อนาทีก่อนวัดและถามผู้ใช้
- ห้ามปลุก api ตลอด 24 ชั่วโมง
- preview ของ Vercel ห้ามต่อฐานข้อมูลจริง
- ห้ามเปิดหรือแก้ `apps/api/.env`

## Review Focus

1. **คำสั่ง seed หยิบ ADMIN จาก `.env` ในเครื่อง** → production ต้องได้ ADMIN ที่ผู้ใช้กรอกตอนนั้นเท่านั้น (Task 3)
2. **รูปสลิปปกติโดนตัดเพราะ CPU ของ Render ช้า** → ต้องอัปโหลดผ่าน ไม่ใช่ขึ้น "เปิดรูปนี้ไม่ได้" (Task 1)
3. **ผู้ใช้ทุกคนถูกนับเป็น IP เดียวกัน หรือปลอม IP ได้** → ต้องแยกคนและปลอมไม่ได้ (Task 5)
4. **ผูก LINE ตอน api หลับ** → event แรกอาจไม่ถึง ผู้ใช้ส่งรหัสอีกครั้งแล้วต้องผูกได้ (Task 6)
5. **ย้อนโค้ดกลับหลัง migration** → โค้ดรุ่นก่อนต้องยังใช้กับฐานข้อมูลใหม่ได้ (Task 7)

ย้ายมาจาก 10A พร้อม Task 0A และ 0B:

6. **ปิดแอปหรือสลับแอประหว่างรอ api ตื่น** → กลับมาแล้วต้องยัง login อยู่ ห้ามถูก logout ทุกเครื่อง (Task 0B)
7. **Render ตอบหน้า "กำลังโหลด" เป็น HTML สถานะ 200** → ต้องถือว่ายังไม่ตื่น (Task 0B)
8. **ตั้งรหัสเชิญเป็นค่าว่างบน host** → สมัครได้ตามปกติ ไม่ใช่เปิด api ไม่ขึ้น (Task 0A)
9. **รหัสที่ส่งต่อทางแชทมีช่องว่างหัวท้าย** → ยังใช้ได้ (Task 0A)
10. **api ไม่ตื่นเลย** → ขึ้น error ที่ลองใหม่ได้หลังรอรอบเดียว ไม่ใช่วนรอ 3 รอบ (Task 0B)

---

## 1. คำถามที่ต้องตัดสิน

| # | เรื่อง | ก (แนะนำ) | ข |
|---|---|---|---|
| **R1** | เวลาย่อรูปที่ตั้งไว้ 3 วินาทีไม่พอบน CPU 0.1 (ข้อ 2) | เพิ่มเป็น 10 วินาที และเลื่อนเกณฑ์ "ล้มเหลวช้า ต้องรอ 1 นาที" จาก 1 เป็น 4 วินาที / ผลเสีย: รูปที่จงใจทำให้ช้ายึดคิวได้นานขึ้น แต่ต้องมีบัญชีและโดนพัก 1 นาที | ให้เว็บย่อรูปก่อนอัปโหลด api เบาลงและเน็ตเร็วขึ้น แต่เปลี่ยนการออกแบบและต้องทดสอบ iPhone ใหม่ |
| **R2** | ตัวปลุก 09:05 | [cron-job.org](https://cron-job.org/en/faq/) ฟรี ตั้งเวลาไทยได้ถ้ามี time zone ให้เลือก (เช็คตอนตั้ง) | GitHub Actions ไม่ต้องสมัครเพิ่ม แต่[อาจช้าหรือถูกข้าม และหยุดเองเมื่อ repo public เงียบ 60 วัน](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) |
| **R3** ✅ | ปลุก 1 หรือ 2 ครั้ง | **ผู้ใช้เลือก: งานเดียวใน cron-job.org ที่รันทั้ง 09:05 และ 09:10 Asia/Bangkok** ครั้งแรกล้มเหลวเพราะตัวปลุกรอแค่ 30 วินาที แต่ api ตื่นแล้ว ครั้งที่สองจึงสำเร็จและรีเซ็ตตัวนับล้มเหลวติดกัน (ครบ 25 ครั้งงานถูกปิด) | **ห้ามแยก 2 งาน** เพราะตัวนับของงาน 09:05 จะไม่ถูกรีเซ็ต / ถ้าเว็บตั้งงานเดียวแบบนี้ไม่ได้ ให้หยุดถามผู้ใช้ |
| **R4** | preview ของ Vercel | ปิด deploy ทุก branch ยกเว้น `main` | เปิดแต่ไม่ใส่ env เห็นได้แค่หน้า Landing ไม่คุ้ม |
| **R5** ✅ | กั้นไม่ให้ deploy ก่อน CI ผ่าน | **ใช้ ruleset ชื่อ `main` ที่มีอยู่แล้ว** ทำงานอยู่ บังคับผ่าน PR และ check ชื่อ `check` (เช็ค 29 Dec 2026 ผ่าน rulesets API) + Render ตั้ง "After CI Checks Pass" | ใช้ Deployment Checks ของ Vercel ด้วย เอกสารไม่ระบุว่า Hobby ใช้ได้ไหม |
| **R6** | รูปสลิปของ production | R2 บัญชีเดิม แต่ **bucket ใหม่ + token ใหม่** เครื่องพัฒนาจะลบรูปจริงไม่ได้ | ใช้ bucket เดิม ไม่ต้องตั้งใหม่ แต่ key ในเครื่องเข้าถึงสลิปจริงได้ |
| **R7** | Swagger บน production | เปิด `/docs` ให้ผู้ตรวจดู ทุก endpoint ยังต้อง login | ปิดบน production ผู้ตรวจต้องรันในเครื่อง |
| **R8** | สำรองข้อมูล | สัปดาห์ละครั้งด้วยมือ (Task 7) และก่อน migration ทุกครั้ง | ทำเฉพาะก่อน migration แต่ Neon Free ย้อนได้แค่ 6 ชั่วโมง รู้ช้ากว่านั้นข้อมูลหาย |

### 🔍 คำถามเปิด (ผู้ใช้ยังไม่ตัดสิน ต้องถามก่อนเริ่ม Task 0A)

**R9: production ไม่มีค่า `SIGN_UP_INVITE_CODE`** (ลืมใส่หรือค่าหาย) ตามแผนตอนนี้คนนอกจะสมัครได้โดยไม่มีสัญญาณเตือน แล้วใช้เครดิต Claude และโควต้า LINE ได้

| ทางเลือก | ผล |
|---|---|
| ก | api เปิดตามปกติ แต่เขียนคำเตือนใน log ตอนเริ่ม (ไม่พิมพ์ค่า) / ต้องมีคนไปดู log |
| ข | คงตามแผนเดิม ตรวจครั้งเดียวใน Task 4 Step 4 |
| ค | api ไม่ยอมเปิดเมื่อ `NODE_ENV=production` และไม่มีรหัสเชิญ / ปลอดภัยที่สุด แต่ค่าหายแล้วทั้งระบบเปิดไม่ขึ้น และต้องแก้ Review Focus ข้อ 8 กับ test "an empty code turns the feature off" ใน Task 0A |

---

## 2. หน่วยความจำและเวลา: ผลวัดเบื้องต้น

วัดใน container 512 MB ที่ใช้โค้ด api จริง 29 Dec 2026 บน Mac (arm64) **CPU 0.1 ของ Render อาจช้ากว่านี้** จึงใช้ตัดสินได้แค่ว่าอะไรเสี่ยง

| รูป (จำกัด CPU 0.1) | เวลา | memory ของ process ย่อรูป | เพดานปัจจุบัน 3 วินาที / 300 MB |
|---|---|---|---|
| JPEG 12 MP 2.1 MB | 1.0–1.1 วิ | 81 MB | ผ่าน |
| JPEG 24 MP 4.1 MB | 1.4–1.6 วิ | 87 MB | ผ่าน |
| JPEG 48 MP 4.6 MB | 1.4–2.7 วิ | 86 MB | ผ่านแบบเฉียด |
| PNG 16 MP | 1.3–2.7 วิ | 103 MB | ผ่านแบบเฉียด |
| JPEG progressive 16 MP | **2.6–3.8 วิ** | 127 MB | **ไม่ผ่านบางครั้ง** |
| ไฟล์เสีย | 0.5–0.9 วิ | 70 MB | เกือบถึงเกณฑ์ "ล้มเหลวช้า" 1 วินาที |

- **memory พอสำหรับกรณีที่วัด:** api ตอนว่าง 125–165 MB, api + ย่อรูปหนัก 1 ใบ รวมสูงสุด 260 MB ไม่มี process ถูก kill
- **ยังไม่ได้วัด:** อัปโหลดพร้อมกันเต็ม 10 ช่อง และรูปที่ใช้ memory ถึงเพดาน 300 MB ประเมินกรณีแย่สุดราว 165 + 300 + 100 = **565 MB ซึ่งเกิน 512** → Task 1
- **ปัญหาหลักคือเวลา ไม่ใช่ memory** → R1
- **api เปิดเสร็จใน 20–45 วินาที** ที่ CPU 0.1 (0.5 CPU ใช้ 1.6 วินาที) ยังไม่รวมเวลาที่ Render เตรียมเครื่อง

**ทางเลือกถ้าวัดแล้วไม่พอ** (ถามผู้ใช้ก่อนทุกข้อ): ลดช่องอัปโหลดพร้อมกันจาก 10 เหลือ 3 → ลดเพดาน memory ต่อรูป → ให้เว็บย่อรูปก่อน → Render แบบเสียเงิน

### 2.1 ระหว่างรอ api ตื่น: ทำไมออกแบบแบบนี้

- **เวลาเปิดที่วัดได้:** api ใช้ 20–45 วินาทีที่ CPU 0.1 บน Mac (Render อาจช้ากว่า) / Render บอกว่าปลุกใช้ราว 1 นาที ([เอกสาร](https://render.com/docs/free) เช็ค 29 Dec 2026)
- **ความเสี่ยงถ้าแค่เพิ่ม timeout:** คำขอต่ออายุ token ค้าง 1 นาที ผู้ใช้สลับแอป คำตอบจึงหาย แต่ api หมุน token ไปแล้ว พอกลับมาใช้ใบเก่าเกิน 30 วินาที ระบบจะถือว่า token ถูกขโมยและ **logout ทุกเครื่อง**
- **ทางแก้:** server ของ Next ถาม `/health` (ไม่เกิน 3 วินาที) **ก่อน**ส่งคำขอที่เปลี่ยน token ถ้ายังไม่ตื่นตอบทันทีว่า "กำลังตื่น" แล้วเบราว์เซอร์ถามซ้ำทุก 2 วินาที ปิดแอประหว่างนี้จึงไม่เสียอะไร
- **Vercel:** Hobby ให้ function ทำงานได้ 300 วินาที ([เอกสาร](https://vercel.com/docs/functions/configuring-functions/duration)) แบบนี้แต่ละคำขอใช้แค่ไม่กี่วินาที
- **Axios ไม่ต้องเพิ่มเวลา:** Render หลับหลังไม่มีคำขอ 15 นาที และ access token อายุ 15 นาที ตอนตื่น คำขอแรกจึงเป็นการต่ออายุ token เสมอ ซึ่งเกิดก่อน Axios เริ่มนับเวลา ยกเว้น Render restart เอง ซึ่งจะเห็น error พร้อมปุ่มลองใหม่ตามเดิม
- **กดบันทึกซ้ำ:** รายการ, รายการประจำ และสลิปส่ง id เดิมทุกครั้งที่กดซ้ำจากฟอร์มเดียวกัน จึงไม่เกิดรายการซ้ำ มี test แล้ว Task 0B เพิ่ม test ช่วงรอ

---

## 3. ข้อเท็จจริงของแต่ละที่

| เรื่อง | ข้อมูล |
|---|---|
| **Render Free** ([free](https://render.com/docs/free)) | 0.1 CPU / 512 MB, หลับหลัง 15 นาที, ตื่นราว 1 นาที, 750 ชั่วโมง/เดือน, ไม่มี shell และ disk, อาจ restart เองได้ |
| Render deploy | [ปิดด้วย SIGTERM แล้วให้เวลา 30 วินาที](https://render.com/docs/deploys) / [ย้อนกลับได้](https://render.com/docs/rollbacks) แต่การย้อนจะปิด auto-deploy |
| **Neon Free** ([plans](https://neon.com/docs/introduction/plans)) | 1 GB ต่อโปรเจกต์, 100 CU-hour/เดือน, หลับหลัง 5 นาที, [ย้อนเวลาได้ 6 ชั่วโมง](https://neon.com/docs/introduction/branch-restore) และ snapshot เอง 1 อัน |
| Postgres | [Neon ใช้ 18 เป็นค่าเริ่มต้น](https://neon.com/docs/postgresql/postgres-version-policy) ตรงกับ `postgres:18.7` ใน docker-compose |
| **Vercel Hobby** ([hobby](https://vercel.com/docs/plans/hobby)) | ใช้ส่วนตัวเท่านั้น ห้ามเชิงพาณิชย์ / function เริ่มต้นอยู่สหรัฐ ต้องเปลี่ยนเป็น [`sin1`](https://vercel.com/docs/regions) |
| Vercel IP | [`X-Forwarded-For` ถูกเขียนทับด้วย IP จริง](https://vercel.com/docs/headers/request-headers) ผู้ใช้ปลอมไม่ได้ |
| Vercel ย้อนกลับ | Hobby [ย้อนได้ 1 deploy ก่อนหน้า](https://vercel.com/docs/instant-rollback) |

### Vercel นำเนื้อหาไปเทรน AI ไหม

**Hobby เปิดไว้เป็นค่าเริ่มต้น และปิดได้** ที่ **Team Settings → Data Preferences → Opt-Out** ([terms ข้อ 3](https://vercel.com/legal/terms), [ประกาศ](https://vercel.com/changelog/updates-to-terms-of-service-march-2026)) มีผลตั้งแต่ตอนปิด ของที่แชร์ไปแล้วดึงกลับไม่ได้ จึงต้อง**ปิดก่อนนำ repo เข้า** / Vercel ยังใช้ข้อมูลการทำงานของระบบได้แม้ปิดแล้ว

### connection string ของ Neon

| ใช้กับ | แบบ | เหตุผล |
|---|---|---|
| api บน Render | **pooled** (host มี `-pooler`) | รับ connection ได้มากกว่า / ตัวกันส่ง LINE ซ้ำล็อกในระดับ transaction จึงใช้ผ่าน pooler ได้ |
| migrate, seed, `pg_dump` | **direct** | [migrate ใช้ล็อกระดับ session ซึ่งผ่าน pooler ไม่ได้](https://neon.com/docs/connect/connection-pooling) |

ทั้งสองแบบใช้ `sslmode=verify-full` ([เอกสาร](https://neon.com/docs/connect/connect-securely)) / ไม่เพิ่มตัวแปร env ใหม่ แค่ส่ง `DATABASE_URL` คนละค่าตอนรันคำสั่ง

---

## 4. env ของแต่ละที่

🔑 = secret สร้างใหม่ด้วย `openssl rand -base64 32` ผู้ใช้รันเองแล้ววางเอง

**Render (api)**

| ชื่อ | ที่มา |
|---|---|
| `NODE_VERSION` | ไม่ต้องตั้ง ถ้า build log แสดงว่าใช้ 24 จาก `.nvmrc` |
| `NODE_ENV`, `PORT` | Render ตั้งให้ (`production`, 10000) |
| `DATABASE_URL` | Neon แบบ pooled |
| `WEB_ORIGIN` | ที่อยู่จริงของ Vercel ไม่มี `/` ท้าย |
| `TRUST_PROXY_HOPS` | เริ่มที่ `1` แล้วพิสูจน์ใน Task 5 |
| `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `INTERNAL_API_SECRET` | 🔑 3 ค่าไม่ซ้ำกัน |
| `SIGN_UP_INVITE_CODE` | ผู้ใช้สุ่ม อย่างน้อย 12 ตัว |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Cloudflare ตาม R6 |
| `ANTHROPIC_API_KEY` | key ใหม่จาก Claude Console |
| `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_BASIC_ID` | LINE Developers Console |
| `RECEIPT_DAILY_LIMIT` | ไม่ต้องตั้ง (50) |

`ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` และ `TEST_DATABASE_URL` **ไม่ใส่บน Render** ใช้เฉพาะตอน seed หรือ test

**Vercel (web) เฉพาะ Production**

| ชื่อ | ที่มา |
|---|---|
| `API_URL`, `NEXT_PUBLIC_API_URL` | ที่อยู่ของ Render / ตัวหลังฝังตอน build เปลี่ยนแล้วต้อง deploy ใหม่ |
| `AUTH_SECRET` | 🔑 |
| `INTERNAL_API_SECRET` | ค่าเดียวกับบน Render |
| `TRUST_PROXY_HOPS` | เริ่มที่ `1` |
| `SIGN_UP_INVITE_REQUIRED` | `true` (ถ้า Q1 ของ 10A = ก) |

---

## 5. Tasks

👤 = ผู้ใช้กดเอง / 🤖 = Claude ทำได้

### Task 0A: รหัสเชิญ (ย้ายมาจาก 10A)

- [ ] **Step 0:** แก้เอกสารก่อนโค้ด: spec ข้อ 11, 11.1 (ลบคำว่า "ยังไม่ทำ"), session-guide ข้อ 1.1 เพิ่มแถว SRS **FR-01** "เมื่อเปิดใช้รหัสเชิญ ต้องกรอกรหัสที่ถูกต้องจึงสมัครได้ ตรวจก่อนอีเมลซ้ำ", design-system เพิ่มช่องรหัสเชิญและกล่องรอ api ตื่น, README เพิ่ม env และข้อจำกัด D4 / คำตอบ Q1–Q5 อยู่ในแผน 10A

**Files:**
- Create: `apps/api/src/common/same-secret.ts` (ย้าย `isSameSecret` ออกจาก `client-ip.ts`), `apps/api/test/invite-code.db-spec.ts`
- Modify: `packages/shared/src/auth.schema.ts`, `apps/api/src/config/env.ts`, `apps/api/src/config/env.spec.ts`, `apps/api/src/auth/auth.service.ts`, `apps/api/test/support/env.ts` (ล้าง `SIGN_UP_INVITE_CODE`), `apps/api/.env.example`, `apps/web/.env.example`, `apps/web/lib/env.server.ts`, `apps/web/lib/auth/actions.ts`, `apps/web/lib/auth/auth.ts`, `apps/web/app/(guest)/register/page.tsx`, `apps/web/components/auth/sign-up-form.tsx`, `apps/web/components/auth/auth-forms.test.tsx`

**Interfaces:**
- Produces: `isSameSecret(actual: string, expected: string): boolean`
- `signUpSchema` เพิ่ม `inviteCode: z.string().trim().max(100, 'รหัสเชิญยาวเกินไป').optional()` (seed ใช้ schema นี้ จึงต้องไม่บังคับ)
- `signUpWithInviteSchema` = `signUpSchema` ที่บังคับ `inviteCode` ด้วยข้อความ "กรุณากรอกรหัสเชิญ" (ใช้เฉพาะในฟอร์ม)
- `Env.SIGN_UP_INVITE_CODE?: string` ค่าว่าง → `undefined`, trim, อย่างน้อย 12 ตัว
- `SignUpForm({ inviteRequired }: { inviteRequired: boolean })`

- [ ] **Step 1:** test ฝั่ง api

```ts
// ตั้ง SIGN_UP_INVITE_CODE เป็นค่าสุ่มใน test ก่อนสร้างแอป
test('the right code, even with spaces around it, signs up', … 201
test('a missing code is a 400 under inviteCode', … details: [{ path: 'inviteCode', message: 'กรุณากรอกรหัสเชิญ' }]
test('a wrong code is refused before the email is checked', …
  // อีเมลที่มีอยู่แล้ว + รหัสผิด = 400 ของ inviteCode ไม่ใช่ 409
  expect(findUnique).not.toHaveBeenCalled();
test('an existing account logs in without a code', … 200
test('wrong codes count toward the auth limit', … ครั้งที่ 11 จาก IP เดิม = 429
test('the code never reaches a log or a response', …
  expect(allLogs + response.text).not.toContain(CODE); expect(…).not.toContain(WRONG_CODE);
test('without the setting sign-up works and ignores the field', … 201
// env.spec
test.each(['', '   '])('an empty code (%j) turns the feature off', …
test('a short code stops the api and the message does not print it', …
```

- [ ] **Step 2:** Run `pnpm --filter @expense/api test:db invite-code` และ `test:unit env` Expected: FAIL (สมัครได้ 201 ทั้งที่รหัสผิด)
- [ ] **Step 3:** เพิ่ม `private assertInvited(inviteCode: string | undefined): void` ใน `AuthService` เรียกเป็นบรรทัดแรกของ `signUp` ใช้ `fieldError(400, 'inviteCode', …)`
- [ ] **Step 4:** Run คำสั่งเดิม + `test:db auth seed` Expected: PASS
- [ ] **Step 5:** test ฝั่งเว็บ

```ts
test('no invite field by default', …
test('shows the field and stops an empty one before sending', …
  expect(signUp).not.toHaveBeenCalled(); // "กรุณากรอกรหัสเชิญ" ใต้ช่อง
test('the field appears when the api asks for a code the page did not know about', …
  // inviteRequired={false}, action ตอบ details path inviteCode → ช่องโผล่พร้อม error ค่าที่กรอกไว้ยังอยู่ และไม่หายตอนกดส่งอีกครั้ง
test('without a code nothing named inviteCode is sent to the api', …
  // actions.test.ts: Auth.js แปลง undefined เป็นคำว่า "undefined" จึงต้องตัด key ออกก่อน
  expect(JSON.parse(fetchBody)).not.toHaveProperty('inviteCode');
```

- [ ] **Step 6:** ลงมือฝั่งเว็บ: `RegisterPage` อ่าน `SIGN_UP_INVITE_REQUIRED` จาก env ฝั่ง server ตอนมีคำขอ (หน้าต้องไม่ถูกสร้างไว้ตั้งแต่ build) และห้ามใช้ชื่อขึ้นต้น `NEXT_PUBLIC_` / ช่องใช้ `TextField` เดิม `autoComplete="off"` ข้อความตาม Q3 พร้อมคอมเมนต์ `🔍 รีวิว` จนกว่าจะอนุมัติ
- [ ] **Step 7:** Run `pnpm --filter @expense/web test auth-forms actions` และ `pnpm test:layout` Expected: PASS / ถ่ายภาพ 360 px ทั้งแบบมีช่องและไม่มีช่อง
- [ ] **Step 8:** Commit `feat(auth): require an invite code when one is configured`

### Task 0B: รอ api ตื่น

**Files:**
- Create: `apps/web/lib/auth/api-awake.ts` (server), `apps/web/lib/api/waking.ts` (เบราว์เซอร์), `apps/web/components/common/waking-notice.tsx` และ test ของทั้งสาม
- Modify: `apps/web/lib/auth/auth-api.ts`, `apps/web/app/api/session/route.ts`, `apps/web/lib/auth/actions.ts`, `apps/web/lib/auth/auth.ts`, `apps/web/lib/api/access-token.ts`, `apps/web/components/auth/use-auth-form.ts`, `apps/web/components/query-provider.tsx`, `apps/web/app/layout.tsx`

**ทำไม refresh ต้องสั้นกว่า 30 วินาที:** `GRACE_PERIOD_MS` ใน `refresh-token.service.ts` = 30 วินาที ถ้า api หมุน token แล้วแต่คำตอบหาย และเว็บรอครบ 30 วินาทีก่อนลองใหม่ ใบเก่าจะพ้นช่วงผ่อนผัน แล้ว session ถูกลบทุกเครื่อง / 10 วินาทีทำให้การลองซ้ำอัตโนมัติยังอยู่ในช่วงผ่อนผัน

**ความเสี่ยงที่เหลือ:** ถ้า api หมุน token แล้วดับก่อนตอบ การลองซ้ำต้องรอ api ตื่นราว 1 นาที ใบเก่าจึงพ้นช่วงผ่อนผันและทุกเครื่องถูก logout / เกิดได้เฉพาะตอน Render restart พอดี ข้อมูลไม่หาย แค่ login ใหม่ / ก่อนลงมือให้แจ้งผู้ใช้อีกครั้ง ห้ามแก้ `GRACE_PERIOD_MS` เอง

**Interfaces:**
- Consumes: `GET /health` จาก 10A Task 1
- Produces:
  - `isApiAwake(): Promise<boolean>` ถามครั้งเดียว ไม่เกิน 3 วินาที เป็นจริงเมื่อได้ JSON `{status:'ok'}` เท่านั้น / จำผล "ตื่น" 5 นาที (สั้นกว่า 15 นาทีที่ Render รอก่อนหลับ) ไม่จำผล "หลับ"
  - `forgetAwake(): void` ลบค่า "ตื่น" ที่จำไว้ `auth-api.ts` เรียกทันทีเมื่อคำขอจริงถึง api ไม่สำเร็จ: ต่อไม่ติด, timeout, 502, 503, 504 (error อื่นที่ api ตอบเอง เช่น 401 ไม่ลบ)
  - `class ApiAsleepError extends Error` โยนจาก `authApi.signUp`, `login`, `refresh` **ก่อน**ส่งคำขอจริง
  - `/api/session` ตอบ 503 `{ waking: true }` / `AuthActionResult` ฝั่งไม่สำเร็จเพิ่ม `waking?: true`
  - `retryWhileWaking<T>(attempt: () => Promise<T>, isWaking: (result: T) => boolean): Promise<T>` ห่าง 2 วินาที เริ่มครั้งใหม่ได้ไม่เกิน 90 วินาที แล้วคืนผลล่าสุด
  - `useIsWaking(): boolean` เป็นจริงเมื่อรอเกิน 5 วินาที
  - `class SessionUnavailableError extends Error` ที่ `QueryProvider` ไม่ลองซ้ำ

- [ ] **Step 1:** test

```ts
// api-awake.test.ts
test.each([
  ['refused', () => Promise.reject(new TypeError())],
  ['502', () => new Response('', { status: 502 })],
  ['a loading page with status 200', () => new Response('<html></html>')],
])('%s means still asleep', …
test('remembers awake for 5 minutes, never asleep', …

test.each(['connection refused', 'timeout', '502', '503', '504'])('%s on a real request forgets awake', …
  // คำขอถัดไปต้องถาม /health ก่อนอีกครั้ง
test('a 401 from the api keeps awake', …

// auth-api.test.ts
test.each([['refresh', 10_000], ['logout', 10_000], ['login', 30_000], ['signUp', 30_000]])('%s gives up after %i ms', …
test('an automatic retry after a lost refresh answer arrives inside the grace period', …
  // เวลาปลอม: ส่ง refresh ครั้งแรกที่ 0, คำตอบหาย → ครั้งถัดไปที่ส่งอัตโนมัติ (QueryProvider ลองซ้ำ) ใช้ token เดิม
  // api หมุน token ได้เร็วสุดตอนรับคำขอแรก จึงวัดจากเวลาที่ส่งครั้งแรก
  expect(secondRefreshSentAt - firstRefreshSentAt).toBeLessThan(30_000);

// session/route.test.ts
test('while the api sleeps the refresh token is never sent', …
  expect(calledPaths).toEqual(['/health']);
  expect(response.status).toBe(503); expect(await response.json()).toEqual({ waking: true });
  expect(response.headers.has('set-cookie')).toBe(false);

// waking.test.ts (เวลาปลอม)
test('asks again every 2 seconds until awake', …
test('gives up after 90 seconds with the last result', …
test('the notice shows after 5 seconds and hides when done', …

// auth-forms / actions
test('login waits, then signs in once', … // /auth/login ถูกเรียกครั้งเดียว
test('pressing the button again while waiting sends nothing more', …

// query-provider.test.tsx
test('an api that never wakes shows the error after one wait, not three', …

// record-form.test.tsx
test('saving while the api wakes creates one record', … // POST /transactions 1 ครั้ง ปุ่มล็อก
```

- [ ] **Step 2:** Run `pnpm --filter @expense/web test waking api-awake session auth-forms query-provider record-form` Expected: FAIL
- [ ] **Step 3:** ลงมือตาม Interfaces / `auth-api.ts` แยก timeout: refresh และ logout 10_000, login และสมัคร 30_000 พร้อมคอมเมนต์เหตุผลด้านล่าง / **ห้ามแก้ `GRACE_PERIOD_MS` และกฎ reuse** / `WakingNotice` เป็นกล่อง `role="status"` ตำแหน่งและกรอบเดียวกับ toast วางใน `app/layout.tsx` ที่เดียว ข้อความตาม Q5
- [ ] **Step 4:** Run คำสั่งเดิม + `pnpm --filter @expense/web test` Expected: PASS
- [ ] **Step 5:** ลองจริงในเครื่อง: เปิดเว็บโดยยังไม่เปิด api, กด login, รอ 20 วินาทีแล้วเปิด api Expected: ข้อความขึ้นที่ราว 5 วินาที แล้ว login สำเร็จเอง / ทำซ้ำโดยปิดแท็บระหว่างรอ แล้วเปิดใหม่ Expected: ยัง login อยู่ / ถ่ายภาพ 360 px
- [ ] **Step 6:** Commit `feat(web): wait for a sleeping api without risking the session`

### Task 1: วัดการอัปโหลดในเครื่องก่อน deploy 🤖

**Files:** Create `apps/api/test/bench/upload-memory.md` (วิธีวัดและผล) / Modify `apps/api/src/receipt/resize-in-child.ts`, `resize-in-child.spec.ts`, spec ข้อ 9 (ถ้า R1 = ก)

- [ ] **Step 1:** (R1 = ก) แก้ spec ข้อ 9 ก่อน แล้วแก้ test ให้คาด `MAX_MILLISECONDS = 10_000`, `SLOW_FAILURE_MILLISECONDS = 4_000` Run `pnpm --filter @expense/api test:unit resize-in-child` Expected: FAIL → แก้ค่า → PASS
- [ ] **Step 2:** สร้าง image จาก `git archive HEAD` (จึงไม่มี `.env`) รัน api กับ Postgres ใน network แยก ใช้ที่เก็บรูปปลอม จำกัด `--memory=512m --memory-swap=512m --cpus=0.1`
- [ ] **Step 3:** อัปโหลดผ่าน HTTP จริง: 12, 24, 48 MP, progressive 16 MP, PNG 16-bit ที่หนักสุดซึ่งยังรับได้ แล้วอัปโหลดพร้อมกัน 10 คำขอจากหลายบัญชี จด `memory.peak`, `oom_kill` และเวลาตอบ แต่ละรอบไม่เกินราว 1 นาที
- [ ] **Step 4:** เกณฑ์ผ่าน: `oom_kill` = 0, สูงสุดไม่เกิน 460 MB (เผื่อ 10%), รูปทุกแบบที่ spec รับต้องผ่าน / ไม่ผ่าน → **หยุด** ห้ามเปลี่ยนเอง / ถ้า 10 ช่องเกิน 460 MB ให้วัดแบบ 3 ช่องด้วย แล้วส่งผลทั้งสองแบบให้ผู้ใช้เลือก
- [ ] **Step 5:** วัดคำขอต่อนาทีจากการใช้งานปกติในเครื่อง: เปิด Home → บันทึก 3 รายการ → ประวัติ + กรอง 3 ครั้ง → สรุปภาพรวม เปลี่ยนเดือน 3 ครั้ง → สแกน 1 ใบแล้วรออ่าน นับที่ api แยกตามนาที / ทำซ้ำแบบ 2 เครื่องใน Wi-Fi เดียวกัน / รายงานค่าสูงสุดเทียบ 100 **ห้ามเปลี่ยนลิมิต**
- [ ] **Step 6:** ลบ container และ image ที่สร้าง แล้ว commit `perf(api): resize limits for a 0.1 CPU host`

### Task 2: ป้องกันก่อนเชื่อมต่อ

**Files:** Create `apps/web/vercel.json`

- [ ] **Step 1:** 👤 สมัคร Vercel ด้วย GitHub → **ปิด AI training ก่อน** (Team Settings → Data Preferences) → ยังไม่ import repo
- [ ] **Step 2:** 🤖 `vercel.json`: `regions: ["sin1"]` และ (R4 = ก) `git.deploymentEnabled` ปิดทุก branch ยกเว้น `main` ([เอกสาร](https://vercel.com/docs/project-configuration/git-configuration)) / pattern สำหรับชื่อที่มี `/` ยังไม่ยืนยัน จึงพิสูจน์ใน Task 4 Step 5
- [ ] **Step 3:** 🤖 เช็ค ruleset ซ้ำด้วย `gh api 'repos/{owner}/{repo}/rules/branches/main'` Expected: มี `required_status_checks` ที่ context `check` / ไม่สร้าง branch protection ซ้ำ และไม่ใช้ API แบบเก่า (`/branches/main/protection`) เพราะไม่แสดง ruleset
- [ ] **Step 4:** Commit แล้วเปิด PR ของ 10B, ตรวจความปลอดภัย, merge หลังผู้ใช้อนุญาต

### Task 3: Neon

- [ ] **Step 1:** 👤 สมัคร Neon → สร้างโปรเจกต์ Postgres **18** region **AWS Singapore** (เปลี่ยน region ทีหลังไม่ได้)
- [ ] **Step 2:** 👤 รันในเครื่องตัวเองที่ `apps/api` ค่าที่พิมพ์ไม่ขึ้นจอและไม่ลงประวัติคำสั่ง (zsh)

```bash
(
  read -rs "DATABASE_URL?Neon direct URL: "; echo
  read -r  "ADMIN_NAME?ชื่อ ADMIN: "
  read -r  "ADMIN_EMAIL?อีเมล ADMIN: "
  read -rs "ADMIN_PASSWORD?รหัสผ่าน ADMIN: "; echo
  export DATABASE_URL ADMIN_NAME ADMIN_EMAIL ADMIN_PASSWORD
  pnpm exec prisma migrate deploy && pnpm exec prisma db seed
)
```

ต้องกรอกครบทั้ง 4 ค่า เพราะค่าที่ไม่ได้ส่งจะถูกอ่านจาก `apps/api/.env` ในเครื่องแทน / ก่อนรัน 🤖 ทดสอบชุดคำสั่งนี้กับ Postgres เปล่าในเครื่องด้วยค่าสมมติ

- [ ] **Step 3:** 👤 ตรวจใน SQL Editor ของ Neon Expected: ผู้ใช้ 1 คน role `ADMIN`, หมวดตั้งต้น 20 แถว และ index ที่เขียนเองอยู่ครบ

```sql
SELECT role, count(*) FROM "User" GROUP BY role;
SELECT count(*) FROM "DefaultCategory";
SELECT indexname FROM pg_indexes WHERE indexdef LIKE '%lower%WHERE%';
```

### Task 4: Render และ Vercel

- [ ] **Step 1:** 👤 Render → New Web Service จาก repo นี้

| ช่อง | ค่า |
|---|---|
| Region / Instance | Singapore / Free |
| Root Directory | เว้นว่าง (ต้องใช้ `packages/shared`) |
| Build Command | `pnpm install --frozen-lockfile && pnpm build:shared && pnpm --filter @expense/api build` |
| Start Command | `node apps/api/dist/main.js` (ไม่ผ่าน pnpm เพื่อให้ได้รับ SIGTERM ตรงและใช้ memory น้อยลง) |
| Health Check Path | `/health` |
| Auto-Deploy | After CI Checks Pass |

env ตามข้อ 4 โดย `WEB_ORIGIN` ใส่ `https://example.com` ไปก่อน / ถ้า build ไม่ใช้ pnpm 12.10.1 ให้เติม `corepack enable &&` ข้างหน้า

- [ ] **Step 2:** 🤖 ตรวจจากภายนอก: `/health` ได้ `{"status":"ok"}`, `/docs` เป็นไปตาม R7, endpoint อื่นไม่มี token ได้ 401 / 👤 ดู log ว่าไม่มีค่า env หลุด
- [ ] **Step 3:** 👤 Vercel → Import repo, Root Directory `apps/web`, Build Command `pnpm -w build:shared && pnpm build` (`next build` อย่างเดียวล้ม เพราะ `packages/shared/dist` ไม่อยู่ใน git), env ตามข้อ 4 เฉพาะ **Production** → Deploy → นำที่อยู่จริงไปแก้ `WEB_ORIGIN` บน Render
- [ ] **Step 4:** 👤 สมัครบัญชีจริงด้วยรหัสเชิญ, login, บันทึก 1 รายการ, สแกน 1 ใบ / 🤖 ลองสมัครแบบไม่มีรหัส Expected: 400 ใต้ช่องรหัสเชิญ
- [ ] **Step 5:** 🤖 push branch ทดลองชื่อแบบ `chore/preview-check` (ขออนุญาตก่อน) Expected: ไม่มี preview เกิดขึ้น / 👤 ดูว่า env ทุกตัวไม่ติ๊ก Preview
- [ ] **Step 6:** 👤 ตั้ง**งานเดียว**ใน cron-job.org เรียก `GET /health` เวลา 09:05 และ 09:10 Asia/Bangkok ตั้งแบบนี้ไม่ได้ให้หยุดถาม / 🤖 เช็คว่า health check ของ Render ไม่ทำให้ api ตื่นตลอด: ทิ้งไว้ 20 นาทีแล้วเรียก Expected: ตอบช้าเพราะเพิ่งตื่น ถ้าไม่หลับเลยให้ถอด Health Check Path เพราะผู้ใช้ห้ามปลุกตลอดและกินโควต้า 750 ชั่วโมง

### Task 5: พิสูจน์ IP, CORS และ cookie

- [ ] **Step 1:** 🤖 ยืนยันชื่อ header ที่บอกจำนวนครั้งคงเหลือของลิมิตจาก api ในเครื่องก่อน
- [ ] **Step 2:** 🤖 **Render, ปลอม IP:** ส่ง 5 คำขอ แต่ละครั้งใส่ `X-Forwarded-For` ปลอมคนละค่า Expected: ตัวเลขคงเหลือ**ลดต่อเนื่อง** / ถ้ากลับไปเริ่มใหม่ทุกครั้งแปลว่าปลอมได้ ให้ลด `TRUST_PROXY_HOPS`
- [ ] **Step 3:** 👤 **Render, แยกคน:** เรียกจาก Wi-Fi บ้านแล้วจากเน็ตมือถือ Expected: นับ**แยกกัน** / ถ้านับรวมให้เพิ่มทีละ 1 แล้วทำ Step 2 ซ้ำ เอกสารของ Render ไม่ระบุจำนวน proxy จึงต้องใช้ผลจริง
- [ ] **Step 4:** 👤 **Vercel:** login ผิดด้วยอีเมลที่ไม่มีอยู่จริง 11 ครั้งใน 1 นาทีจาก Wi-Fi Expected: ครั้งที่ 11 ขึ้น "ส่งคำขอถี่เกินไป" แล้วเปลี่ยนเป็นเน็ตมือถือทันทียัง login ได้
- [ ] **Step 5:** 🤖 **CORS:** ส่ง `Origin` เป็นเว็บอื่น Expected: `Access-Control-Allow-Origin` ไม่ใช่เว็บนั้น / ส่งที่อยู่ของ Vercel Expected: ได้ค่าตรงกัน
- [ ] **Step 6:** 👤 ดู cookie ใน DevTools Expected: ชื่อ `__Secure-authjs.session-token` มี `Secure`, `HttpOnly`, `SameSite` ห้ามถ่ายภาพที่เห็นค่า

### Task 6: LINE และ iPhone

- [ ] **Step 1:** 👤 LINE Developers Console: Webhook URL = `https://<ที่อยู่ Render>/line/webhook` → เรียก `/health` ให้ตื่นก่อน → **Verify** Expected: Success → เปิด **Use webhook** → เปิด **Webhook redelivery** และ Error statistics
- [ ] **Step 2:** 👤 ผูก LINE ตอน api ตื่น Expected: ตอบกลับว่าผูกสำเร็จ
- [ ] **Step 3:** 👤 ปล่อยให้หลับแล้วส่งรหัสใหม่ จดผลจริง / LINE รอคำตอบแค่ 2 วินาที ([เอกสาร](https://developers.line.biz/en/docs/messaging-api/check-webhook-error-statistics/)) ครั้งแรกจึงอาจเงียบ และการส่งซ้ำไม่รับประกัน / ปกติไม่เจอ เพราะต้องเปิดแอปขอรหัสก่อน ซึ่งปลุก api แล้ว
- [ ] **Step 4:** 👤 สร้างรายการประจำที่ครบกำหนดพรุ่งนี้ แล้วรอดูเช้าวันถัดไป Expected: ได้ข้อความ 1 ครั้งหลังตัวปลุกราว 09:05 และไม่มีข้อความซ้ำ
- [ ] **Step 5:** 👤 iPhone ผ่าน HTTPS: ติดตั้งจากหน้าเข้าสู่ระบบ → login ในแอป → ปิดเปิดใหม่ยัง login อยู่ → สแกนรูปถ่ายใหม่ + รูปจากคลัง + รูป 24 และ 48 MP → กดลิงก์จาก LINE Expected: เปิดใน Safari และหลัง login ไปถึงรายการนั้น
- [ ] **Step 6:** 👤 + 🤖 **วัดเวลาย่อรูปซ้ำบน Render จริง** (R1): อัปโหลดรูป 12, 24, 48 MP และ progressive 16 MP ตอน api ตื่นแล้ว รูปละ 3 ครั้ง ดูเวลาตอบและกราฟ memory Expected: ย่อเสร็จในเพดาน 10 วินาทีทุกครั้ง / เกินหรือใกล้เพดาน (เกิน 7 วินาที) → หยุดถามผู้ใช้
- [ ] **Step 7:** 👤 เปิดแอปหลังทิ้งไว้เกิน 15 นาที แล้วสลับแอประหว่างรอ Expected: มีข้อความรอ และกลับมาแล้วไม่ถูก logout

### Task 7: สำรอง กู้คืน และย้อนกลับ

**Files:** Create `docs/deploy.md` / Modify `README.md`, `docs/project-spec.md`, `docs/spec-changelog.md`

- [ ] **Step 1:** 👤 สำรอง 1 ครั้งตามคำสั่งนี้ เก็บไฟล์**นอก repo** เพราะมีข้อมูลการเงินจริง ใช้ `postgres:18.7` เพื่อให้รุ่นตรงกัน

```bash
read -rs "PGURL?Neon direct URL: "; echo; export PGURL; mkdir -p ~/expense-backup && chmod 700 ~/expense-backup
docker run --rm -e PGURL -v ~/expense-backup:/backup postgres:18.7 \
  sh -c 'umask 077; pg_dump -Fc -d "$PGURL" -f "/backup/$(date +%F).dump"'; unset PGURL
chmod 600 ~/expense-backup/*.dump
ls -la ~/expense-backup
```

Expected: โฟลเดอร์เป็น `drwx------` (700) และไฟล์เป็น `-rw-------` (600) เปิดได้เฉพาะเจ้าของเครื่อง

ถ้า `verify-full` หาใบรับรองใน image ไม่เจอ ให้เพิ่ม `sslrootcert=system` ใน URL และติดตั้ง `ca-certificates` / 🤖 ลองคำสั่งกับฐานข้อมูลในเครื่องก่อน

- [ ] **Step 2:** 🤖 + 👤 ซ้อมกู้: `pg_restore` ลง Postgres เปล่าชั่วคราวในเครื่อง Expected: จำนวนแถวของทุกตารางตรงกับต้นทาง แล้วลบ container ชั่วคราว
- [ ] **Step 3:** เขียน `docs/deploy.md` (ไม่มีค่าจริง) มีตาราง env, ขั้นตอน deploy และตารางนี้

| เหตุการณ์ | ทำอะไร |
|---|---|
| เว็บพัง | Vercel → Instant Rollback (ย้อนได้ 1 รุ่น) |
| api พัง | Render → Rollback แล้วเปิด auto-deploy กลับหลังแก้เสร็จ |
| ข้อมูลเสียไม่เกิน 6 ชั่วโมง | Neon → Restore ไปก่อนเวลาเกิดเหตุ |
| ข้อมูลเสียนานกว่านั้น | สร้างฐานข้อมูลใหม่ กู้จากไฟล์สำรอง แล้วเปลี่ยน `DATABASE_URL` |
| มี migration | สำรอง → รัน migrate → ค่อย merge / migration ต้องใช้กับโค้ดรุ่นก่อนได้ (เพิ่มก่อน ลบทีหลังคนละรอบ) |
| secret หลุด | เปลี่ยนค่าที่บริการนั้นก่อน แล้วแก้ env / เปลี่ยน `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET` หรือ `AUTH_SECRET` แล้วผู้ใช้อาจต้อง login ใหม่ |

- [ ] **Step 4:** 👤 ลอง rollback ของ Render และ Vercel อย่างละ 1 ครั้งตอนยังไม่มีคนใช้ แล้วกลับมารุ่นล่าสุด Expected: `/health` และ login ใช้ได้ทั้งสองทาง
- [ ] **Step 5:** ใส่ผลจริงทั้งหมด (เวลาตื่น, hops, memory จาก Render, คำขอต่อนาที) ใน spec พร้อมติ๊ก 10B, ใส่ลิงก์เว็บใน README ถ้าผู้ใช้อนุญาต, รันชุดตรวจครบ, ตรวจความปลอดภัย แล้วขออนุญาต push / PR
