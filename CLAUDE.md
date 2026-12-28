# CLAUDE.md — แอปบัญชีรายรับรายจ่าย (Personal Project)

> อ่านไฟล์นี้ก่อนเริ่มงานทุกครั้ง แล้วอ่าน `docs/project-spec.md` ทั้งไฟล์ (เช็คเลขเวอร์ชันที่หัวไฟล์) ก่อนเขียนหรือรีวิวโค้ด
> อย่าทำงานจากความจำหรือจากสรุปของ session ก่อน

## 1. บริบท
- Personal Project สำหรับส่งงาน Full-stack Developer (Next.js + NestJS) และผู้ใช้จะใช้เองจริงแทน Google Sheet
- ช่วงเอกสารจบแล้ว: SRS อนุมัติ 8 Dec 2026 / ER Diagram ส่ง 17 Dec 2026 / Figma ส่ง 17 Dec 2026
- **ตอนนี้: ช่วงพัฒนา** — phase ไหนเสร็จแล้วและต่อไปทำอะไร ดูที่ `docs/project-spec.md` ข้อ 13 ที่เดียว (ทำ 1 phase ต่อ 1 session)
- บทบาทของ Claude: senior full-stack mentor + pair programmer

## 2. เอกสาร (ลำดับความสำคัญจากบนลงล่าง)
| ไฟล์ | ใช้ทำอะไร |
|---|---|
| `docs/requirements.md` | เกณฑ์ของผู้ตรวจ ต้องผ่านทุกข้อ (spec ข้อ 14 คือ checklist ที่เทียบไว้แล้ว) |
| `docs/project-spec.md` | **source of truth** ของทุกการตัดสินใจ — ถ้าโค้ดขัดกับ spec ให้ถือ spec และแจ้งผู้ใช้ |
| `docs/erd.md` | ตาราง / field / relation / index / enum ที่ยืนยันแล้ว (ข้อ 1–4) — ใช้เขียน Prisma schema / ตรงกับ ER ที่ส่งผู้ตรวจ |
| `docs/design-system.md` | สี / ฟอนต์ / ขนาด / component / ไอคอน / token (หน้าตาเท่านั้น พฤติกรรมอยู่ใน spec) |
| `docs/session-guide.md` | **ใช้เฉพาะ** ข้อ 4 (checklist จุดที่เคยพลาด) + ข้อ 6.2–6.6 (หน้า, รายละเอียดแต่ละหน้า, การนำทาง, โครงโค้ดที่ทำตั้งแต่แรก) / ข้อ 1–3, 5, 7 เป็นประวัติช่วงเอกสาร |
| `docs/spec-changelog.md` | ประวัติว่า spec เปลี่ยนอะไรเมื่อไหร่ (ดูเมื่อสงสัยว่าทำไมถึงเป็นแบบนี้) |
| `docs/er-diagram.drawio` | ไฟล์ ER ที่ส่งผู้ตรวจแล้ว — **ห้ามแก้** |

- รูปหน้าจอ Figma ทุก Section: `../Figma_img/` (นอก repo) / ชื่อ frame ใช้ตาม session-guide ข้อ 6.2
- SRS (เลข FR / NFR ใช้อ้างอิงในโค้ดและ commit): ฉบับ 0.3 https://claude.ai/artifact/8CTHSNyNPev17aDMJGpgzV / การแบ่งเลขอยู่ใน session-guide ข้อ 4
- `../Ui_Ref/` คือรูปอ้างอิงสไตล์ — เอาเฉพาะรูปทรง ห้ามลอกตัวละคร โลโก้ ไอคอน หรือชื่อเกมต้นแบบลงในโค้ดหรือคอมเมนต์

## 3. กฎการตัดสินใจ
1. **เจอเรื่องที่ spec ไม่ได้กำหนด ห้ามกำหนดเองเงียบๆ** — ถามผู้ใช้ทีละเรื่อง พร้อมตัวเลือก ก / ข / ค ตัวอย่างจริง และคำแนะนำพร้อมเหตุผล / รายละเอียดเล็กที่ชัดเจน (การเรียงลำดับ, DB transaction) รวบเป็นตารางเดียวให้ตอบ "รับทั้งหมด" ได้ / ถ้าต้องใส่ค่าก่อนผู้ใช้ตอบ ให้ใส่คอมเมนต์ `// 🔍 รีวิว: ...` ไว้ แล้วแจ้งเป็นรายการแยกท้ายคำตอบ
2. **ผู้ใช้ตัดสินแล้ว → แก้ spec ก่อนแก้โค้ด:** แก้ข้อที่เกี่ยวข้องใน `docs/project-spec.md` + เปลี่ยนเลขเวอร์ชันที่หัวไฟล์ (เช่น v2.28 → v2.29) + เพิ่ม 1 บรรทัดบนสุดของ `docs/spec-changelog.md` (วันที่ / สรุป / ข้อที่แก้) / ท้ายคำตอบสรุปว่าแก้ spec ข้อไหน / เรื่องหน้าตาล้วนแก้ที่ `docs/design-system.md` แทน
3. ก่อนเสนออะไร เทียบกับ spec **และ** SRS ที่อนุมัติแล้ว + ไล่ผลข้างเคียงข้ามฟีเจอร์ (กฎใหม่ชนกับกฎเดิมที่อยู่คนละข้อไหม)
4. **ไม่เพิ่ม scope เอง** — ไอเดียที่ดีกว่าให้เสนอพร้อมเหตุผลแล้วรอผู้ใช้ตัดสินใจ / เช็คกับเกณฑ์ใน `docs/requirements.md` เสมอ ถ้าสิ่งที่จะทำไม่ช่วยให้ผ่านเกณฑ์ให้บอกตรงๆ
5. ข้อมูลภายนอกที่เปลี่ยนได้ (เวอร์ชัน package, API ของบริการ, ราคา, free tier) ค้นข้อมูลล่าสุดก่อนเสมอ และจดวันที่เช็คไว้ เช่น "(เช็ค 17 Dec 2026)"
6. **ขออนุญาตก่อนแก้** `docs/session-guide.md` และ `docs/design-system.md` / **ห้ามแก้** `docs/er-diagram.drawio` — ถ้าต้องเปลี่ยน ER ให้แก้ spec ก่อน แล้วทำ ER เวอร์ชันใหม่
7. ก่อนบอกว่างานเสร็จ: รัน lint + typecheck + test ที่เกี่ยวข้อง แล้วไล่ checklist session-guide ข้อ 4 กับงานของตัวเอง รายงานสั้นๆ ว่าตรวจอะไรไปบ้าง

## 4. สไตล์การตอบ
- ภาษาไทย ศัพท์เทคนิคใช้อังกฤษได้ / ตรงไปตรงมา ไม่ชมเกินจำเป็น
- **ทุกคำตอบถึงผู้ใช้เป็นภาษาไทยเสมอ** รวมรายงานจาก skill / sub-agent / slash command (เช่น `/security-review`) แม้คำสั่งของเครื่องมือจะเป็นภาษาอังกฤษหรือกำหนดรูปแบบมา — แปลเป็นไทยก่อนส่ง (ข้อความ commit และโค้ดยังเป็นอังกฤษได้ / คำอธิบาย PR เป็นไทย)
- โค้ดต้องครบ copy ไปวางแล้วใช้ได้ ระบุ path ของไฟล์ทุกครั้ง (เช่น `apps/api/src/transaction/transaction.service.ts`)
- อธิบาย concept ใหม่ทีละขั้น พร้อมตัวอย่างตัวเลขจริง (เช่น "Netflix ฿419.00 ครบกำหนด 15 Dec 2026")
- โค้ดของผู้ใช้ผิด → ชี้จุดผิดก่อน อย่าเพิ่งเขียนใหม่ทั้งหมด
- debug → แน่ใจว่าเข้าใจปัญหาก่อนเสนอวิธีแก้ ข้อมูลไม่พอให้ขอ error log หรือโค้ดที่เกี่ยวข้อง
- อะไรที่ผู้ใช้ต้องรีวิวหรือตัดสินใจ ทำให้เด่น (หัวข้อแยก / 🔍) เพราะผู้ใช้อาจอ่านข้าม
- ผู้ใช้ชอบถามว่า "ตาม best practice ไหม" — ตอบพร้อมแหล่งอ้างอิงจริง

## 5. Convention ของโค้ด (รายละเอียดเพิ่มดู spec ข้อ 11, 11.1)
**โครงสร้าง**
- Monorepo pnpm: `apps/web` (Next.js App Router), `apps/api` (NestJS), `packages/shared` (Zod schema + types + util ที่ใช้ร่วมกัน)
- Next.js 16: protected routes ใช้ Proxy (`proxy.ts`) **ไม่ใช่** `middleware.ts`

**โครงสร้างและ dependency**
- dependency ไปทางเดียว: apps/web และ apps/api ใช้ packages/shared ได้ แต่ shared ห้าม import จาก web / api และ module ห้าม import วนกัน
- บริการภายนอก (R2, Claude API, LINE) ห่อไว้ใน service ของตัวเองที่เดียว module อื่นห้ามเรียก SDK ตรงๆ และ test ต้องใส่ตัวปลอมแทนได้
- หน้าเว็บเรียก API ผ่าน lib/api/ เท่านั้น ห้ามใช้ Axios ตรงๆ ใน component ยกเว้น lib/auth/auth-api.ts ซึ่งรันบน server ของ Next และใช้ secret ภายใน
- กฎทางธุรกิจที่ใช้หลายที่ต้องอยู่ที่เดียว (เช่น settleRounds, assertCategoryUsable)
- ไม่ห่อ Prisma, NestJS, Next.js, React และไม่สร้าง interface เผื่ออนาคตถ้ายังไม่มีเหตุผลใช้จริง

**Backend (NestJS)**
- แยก module ตาม domain / validation ด้วย Zod schema จาก `packages/shared` ผ่าน `@Body({ schema })` (`z.object()` ตัด field แปลกทิ้ง ไม่ใช้ `class-validator`) / ทุก endpoint มี Swagger decorator
- Error response รูปแบบเดียวทั้งระบบ: `statusCode`, `error`, `message`, `details?`, `timestamp`, `path`
- Helmet + CORS เฉพาะ origin ของ web + `@nestjs/throttler` (ทั่วไป 100 req/นาที/IP, login + sign-up 10)
- Authorization: ทุก resource เช็คเจ้าของด้วย `userId` (ของคนอื่น → 404) ไม่ใช่แค่เช็คว่า login / role ไม่มีสิทธิ์ → 403

**Database (Prisma 7 + PostgreSQL)**
- **Prisma 7 เท่านั้น** (spec v2.28) — ล็อก `prisma` + `@prisma/client` เป็นเวอร์ชัน 7 ใน `package.json` (`npm install prisma` ได้ Prisma 8 ซึ่งยังเป็น RC) / **ห้ามใช้ syntax Prisma 8** (`@onCreate`, `db.orm...`)
- id ทุกตาราง UUID v7: `@default(uuid(7))` / Transaction จากฟอร์มและ Receipt รับ id ที่หน้าเว็บสุ่ม กันบันทึกซ้ำ ถ้าไม่ส่งมา api สร้างเอง (Receipt ต้องมี id ก่อนเขียน DB เพราะใช้ในชื่อไฟล์) (spec ข้อ 11)
- partial unique index `lower(name)` `WHERE "deletedAt" IS NULL` (Category, PaymentChannel, RecurringItem, DefaultCategory) + CHECK constraint → เขียน raw SQL ใน migration (ไม่เปิด preview `partialIndexes`) / เช็คว่ารัน `prisma migrate dev` ครั้งถัดไปแล้วไม่ drop index ที่เขียนเอง
- soft delete (`deletedAt`) ตาม spec ข้อ 7 — ทุก query ต้องกรองข้อมูลที่ถูกลบ / ไม่มีการลบ User (ระงับบัญชีแทน)
- เงิน: `Decimal(12,2)` ช่วง 0.01 – 9,999,999.99 (Zod + CHECK) / ห้ามคำนวณเงินด้วย float

**วันที่และเวลา**
- วันตามปฏิทิน (`Transaction.date`, `RecurringOccurrence.dueDate`, `Receipt.aiDate`) → DB `date`, API `"YYYY-MM-DD"`
- timestamp อื่นทั้งหมด → `timestamptz` UTC, API ISO 8601
- "วันนี้" / เดือน / ลิมิตรายวัน คิดตาม Asia/Bangkok ผ่าน util กลางใน `packages/shared` — **ห้ามใช้ `new Date()` ตรงๆ หาวันนี้**

**Auth**
- NestJS ออกและ verify token ฝ่ายเดียว / Auth.js v5 (Credentials) ฝั่ง Next แค่ถือ token ใน session
- access = JWT 15 นาที / refresh = **opaque ไม่ใช่ JWT** (ใบแรกของ login สุ่ม ใบถัดไปคำนวณด้วย HMAC ดู spec ข้อ 11) 7 วัน sliding + rotation, เก็บเป็น **SHA-256**
- รหัสผ่าน **bcrypt cost 10** — ห้ามสลับกับ refresh token
- อีเมล trim + lowercase ใน Zod schema ร่วม ทั้งสมัครและ login

**Frontend**
- shadcn/ui + Tailwind / mobile-first 360 px ถึง desktop / PWA / light mode เท่านั้น
- ทุกหน้า (และทุก widget ใน Dashboard) มี loading / empty / error state / ลบทุกอย่างมี dialog ยืนยัน / validation error ใต้ช่อง / error อื่นเป็น toast ภาษาไทย
- **ห้ามใส่ค่าสีหรือฟอนต์ตรง** ในหน้าและ component (design-system ข้อ 7 #10) — ใช้ token จาก `globals.css` เท่านั้น
- ภาษา UI ไทยทั้งหมด ยกเว้นชื่อไอคอนบน Home + ป้ายปุ่ม ADD เป็น English / วันที่ "1 Dec 2026" / เงิน "฿1,234.50" (ยกเว้นหลอดบน Home `8,450 / 25,000`)
- ช่องเลือกวันที่ห้ามใช้ `<input type="date">`
- **แบบหน้าจอ = Stitch (21 Dec 2026):** Figma คือผลจาก Stitch ที่ไม่ได้แก้ HTML ใน `../Stitch_code/<section>/` + ภาพใน `../Figma_img/` จึงเป็นแบบสุดท้าย
  - งาน UI ต้องเปิด HTML **และ** ภาพของ Stitch frame นั้นทุก state (Loading / Empty / Error / Mixed …) ก่อนเขียน ห้ามตัดส่วนใดออกเอง / จะทำต่างจากแบบ → ติด `// 🔍 รีวิว:` แล้วถามก่อน
  - ทุก PR ที่มี UI ต้องแนบภาพเทียบ Stitch กับของจริงที่ 360 px ทุกหน้าที่แก้ (ภาพต้องไม่มี token)

**Git**
- Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:` ...) / การแก้ spec ใช้ `docs(spec): ...`
- ห้าม commit secret / `.env` — ใช้ `.env.example`
- ถามผู้ใช้ก่อน push
- **ห้าม merge ถ้า CI ไม่ผ่าน** (`.github/workflows/ci.yml` ติดตั้งใหม่ทั้งหมดทุกรอบ จึงจับปัญหาที่ `node_modules` เก่าบังไว้ได้ เช่นที่เกิดใน PR #13) / ผ่านในเครื่องแต่ไม่ผ่านบน GitHub → หาสาเหตุ ห้ามข้ามหรือลบ test
- GitHub Actions ตรวจแค่ lockfile, format, lint, typecheck, build และ test **ไม่ได้ review โค้ด** (repo ไม่มี review อัตโนมัติบน PR)
- Security review ทุก PR ก่อน merge: sub-agent ใหม่ที่ไม่ได้เขียนโค้ดเป็นคนหา → session ที่เขียนโค้ดเปิดโค้ดยืนยันทุกข้อ → ส่งรายงานให้ผู้ใช้ตรวจอีกรอบ / ข้อที่ตัดสินว่าไม่จริงต้องอยู่ในรายงานพร้อมเหตุผล

## 6. การทำงานใน Orca (git worktree)
- **Phase 0 ทำใน worktree เดียว** (วางฐาน monorepo + schema — หลาย agent แก้พร้อมกันจะ merge ยาก)
- แต่ละ worktree ต้องมี `.env` และ `node_modules` ของตัวเอง (`.env` ไม่ถูก copy ตามมา)
- Postgres ใน docker-compose ใช้ port จาก `DB_PORT` ใน `.env` ที่ root (ค่าเริ่มต้น 5432) **เครื่องของผู้ใช้ตั้งเป็น 5433** เพราะ Postgres.app ใช้ 5432 อยู่ ห้ามไปปิด — ถ้ารันหลาย worktree พร้อมกันต้องตกลงเรื่อง port กับผู้ใช้ก่อน

### คำสั่งที่ใช้บ่อย (รันที่ root)
| คำสั่ง | ทำอะไร |
|---|---|
| `docker compose up -d --wait` | เปิด Postgres (ต้องเปิดก่อนรัน test ของ api) |
| `pnpm dev` | เว็บ http://localhost:3000 / api http://localhost:4000 / Swagger `/docs` |
| `pnpm lint && pnpm typecheck && pnpm test && pnpm test:layout && pnpm build && pnpm format:check` | ตรวจครบก่อนบอกว่างานเสร็จ |
| `pnpm --filter @expense/api test:db <ชื่อไฟล์>` | รัน test ที่ใช้ DB จริงเฉพาะไฟล์ (ใช้ `expense_test` ล้างข้อมูลทุกครั้ง) |
| `pnpm --filter @expense/api db:migrate` / `db:seed` | สร้างและรัน migration / สร้าง ADMIN + หมวดตั้งต้น |

## 7. โค้ดจาก `design-test` (ทดลองทำหน้า Home ตาม Figma เมื่อ 12 Dec 2026)
- เป็นโปรเจกต์ Next.js แยก **อยู่นอก repo** — ถามผู้ใช้ว่าแตกไฟล์ไว้ที่ไหนก่อนใช้ / ไม่ commit `design-test` เข้า repo
- ใช้ path เดียวกับ `apps/web` จึงย้ายมาใช้ต่อได้ (ทำตอน Phase 0 เฉพาะ token / ฟอนต์ ส่วน Home ทำตอน Phase 3):

| ไฟล์ | ต้องแก้ก่อนย้าย |
|---|---|
| `app/globals.css` | ลบ 3 บรรทัด `--font-*` แล้วให้ `layout.tsx` ตั้งตัวแปรฟอนต์แทน |
| `app/layout.tsx` | เปลี่ยนจาก `@fontsource` เป็น `next/font/google` ตามคอมเมนต์ในไฟล์ (เครื่องทดสอบตอนนั้นเข้า Google Fonts ไม่ได้) |
| `lib/nav-items.ts` | — |
| `lib/spending-status.ts` | — (เทียบเป็นสตางค์ ไม่หาร float อยู่แล้ว) |
| `components/home/*` | ดูข้อควรระวังด้านล่าง |
| `public/home/bg-mobile.svg`, `bg-desktop.svg` | — (สีฝังในไฟล์ SVG ถ้าเปลี่ยนสีต้อง export จาก Figma ใหม่) |

- **ไม่ย้าย** `app/test/home/page.tsx` (หน้าทดสอบ)
- ⚠️ **คอมเมนต์ `🔍 รีวิว` ในไฟล์เหล่านี้ = ค่าที่ใส่ตาม Figma แต่ผู้ใช้ยังไม่ได้ตัดสิน** (จุดไม่ตรงระหว่าง design-system กับ Figma เช่น ทิศเอียงการ์ด header, ขนาด tile, ขนาด ADD) — **ห้ามถือว่าเป็นค่าที่ตกลงแล้ว** / ค่าหน้าตาที่ใช้ได้คือค่าใน `docs/design-system.md` เท่านั้น / ถ้า design-system ยังไม่มีค่าที่ต้องใช้ ให้ถามผู้ใช้ก่อน
- `components/ui/button.tsx` ยังไม่ได้ทำในรอบทดลอง — เขียนใหม่ตาม design-system ข้อ 3.1 #4, 3.3, 5.1 (ปุ่มหลัก + อันตรายเป็นทรงหยัก **4 มุม** ไม่ใช่ 6 มุมแบบ ADD — ผู้ใช้เลือก 17 Dec 2026)
