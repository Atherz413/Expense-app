# Phase 0 — Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **สถานะ:** ผู้ใช้ตัดสินครบแล้ว 17 Dec 2026 (spec v2.30)

**Goal:** วางฐาน monorepo ที่ `lint` / `typecheck` / `test` ผ่าน, DB มีครบ 10 ตารางพร้อม index และ CHECK, และหน้าเว็บใช้ token สี/ฟอนต์จาก design-system ได้

**Architecture:** pnpm workspace 3 package: `packages/shared` (Zod + util วันที่, ESM, build เป็น `dist`) ถูกใช้โดย `apps/api` (NestJS, CommonJS) และ `apps/web` (Next.js App Router) / Prisma อยู่ใน `apps/api` เท่านั้น / Postgres รันผ่าน docker-compose

**Tech Stack:** ตารางเวอร์ชันด้านล่าง

**Spec:** `docs/project-spec.md` v2.30 (ข้อ 3, 5, 8, 11, 13), `docs/erd.md` ข้อ 1–4, `docs/design-system.md` ข้อ 1–3, 5.1, 7

## Global Constraints

- Prisma 7 เท่านั้น: ล็อก `prisma` + `@prisma/client` + `@prisma/adapter-pg` แบบ exact / ห้ามใช้ syntax Prisma 8 / ไม่เปิด preview `partialIndexes`
- id ทุกตาราง `@default(uuid(7)) @db.Uuid`
- วันตามปฏิทิน = `@db.Date` / timestamp อื่น = `@db.Timestamptz(3)`
- เงิน `Decimal(12,2)` ช่วง 0.01 – 9,999,999.99
- ห้ามใช้ `new Date()` ตรงๆ หา "วันนี้"
- ห้ามใส่ค่าสีหรือฟอนต์ตรงใน page / component
- Next.js 16 ใช้ `proxy.ts` ไม่ใช่ `middleware.ts` (เริ่มใช้ Phase 1)
- Conventional Commits / ห้าม commit `.env` / ถามผู้ใช้ก่อน push

## เวอร์ชัน (เช็คจาก npm registry 17 Dec 2026)

| Package | เวอร์ชัน | หมายเหตุ |
|---|---|---|
| Node.js | 24 (≥ 24.15) | Nest CLI 12 ต้องการ ≥ 24.15 / เครื่องนี้ 24.23.0 |
| pnpm | 12.8.1 | ตามเครื่องนี้ ล็อกใน `packageManager` |
| typescript | **6.0.3** | ไม่ใช้ 7.0.2 (latest): typescript-eslint และ eslint-config-next รองรับ `<6.1.0`, ts-jest รองรับ `<7` |
| next / eslint-config-next | 16.5.2 | |
| react / react-dom | 19.3.1 | |
| tailwindcss / @tailwindcss/postcss | 4.3.5 | |
| shadcn (CLI) | 4.24.1 | |
| @nestjs/core, common, platform-express, testing | 12.7.0 | 12.7.2 ออกยังไม่ถึง 1 วัน ไม่ผ่านนโยบายอายุ package ของ pnpm |
| @nestjs/cli / config | 12.0.15 / 12.1.1 | |
| zod | 4.6.7 | |
| prisma / @prisma/client / @prisma/adapter-pg | **7.10.1 (exact)** | `latest` ของ `prisma` คือ 8.0.0-rc.43 |
| jest / ts-jest | 30.5.2 / 29.4.15 | |
| vitest | 5.1.2 | |
| eslint | **9.39.5** | ไม่ใช้ 10: eslint-plugin-react, import, jsx-a11y ที่ eslint-config-next ดึงมารองรับถึง ESLint 9 |
| typescript-eslint / eslint-config-prettier | 8.76.0 / 10.2.0 | |
| prettier / prettier-plugin-tailwindcss | 3.10.3 / 0.8.1 | |
| postgres (docker) | 18.7 | |

package ของ phase หลัง (Swagger, throttler, helmet, Auth.js, TanStack Query, Axios, React Hook Form, sharp, AWS SDK) ติดตั้งตอน phase ที่ใช้

## ผลทดลองจริง (17 Dec 2026, โฟลเดอร์ชั่วคราวนอก repo ลบแล้ว)

- Prisma 7.10.1 **ไม่ drop** index `lower(name)`, partial index และ CHECK ที่เขียนเอง: `migrate dev` ครั้งที่ 2 ได้ migration ว่าง และครั้งที่ 3 (เพิ่ม 1 column) มีแค่ `ADD COLUMN` / ลองกับ Postgres 19 beta จึงต้องเช็คซ้ำกับ image จริงใน Task 4
- ชื่อซ้ำ (`KBank` / `kbank`) ได้ error `P2002` / ผิด CHECK ได้ `P2039` (Postgres code `23514`)
- Nest 12 + Jest 30 + ts-jest + Zod + Swagger ทำงานได้ แต่ **ต้องตั้ง `NODE_OPTIONS=--experimental-vm-modules`** (Nest 12 เป็น ESM ล้วน ไม่ตั้งแล้ว test ไม่รัน)

## Review Focus

1. ช่วง 00:00–06:59 เวลาไทย: "วันนี้" ต้องเป็นวันไทย ไม่ใช่วัน UTC (Task 2)
2. ลบ "ขนม" แล้วสร้าง "ขนม" ใหม่ต้องได้ แต่มี 2 อันพร้อมกันไม่ได้ (Task 4)
3. migration ครั้งถัดไปต้องไม่ลบ index ที่เขียนเอง (Task 4)
4. ลืมตั้ง `DATABASE_URL`: api ต้องหยุดตอนเปิดพร้อมบอกชื่อตัวแปร ไม่ใช่พังตอน query แรก (Task 3)
5. ข้อความไทยบนปุ่มต้องขึ้นเป็น Kanit ไม่ใช่ฟอนต์สำรอง (Task 5)

---

### Task 1: โครง monorepo + ESLint / Prettier

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `.nvmrc`, `tsconfig.base.json`, `eslint.config.mjs`, `prettier.config.mjs`, `.prettierignore`, `.editorconfig`

**Interfaces:**
- Produces: script ที่ root `lint`, `format`, `format:check`, `typecheck`, `test`, `build`, `dev` (เรียก `pnpm -r`; build `shared` ก่อนเสมอ) / `tsconfig.base.json` ที่ทุก package `extends`

- [ ] **Step 1:** `pnpm-workspace.yaml`: `apps/*`, `packages/*` และ `catalog` สำหรับ package ที่ใช้มากกว่า 1 ที่ (typescript, zod, @types/node, vitest)
- [ ] **Step 2:** `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `isolatedModules`, `esModuleInterop`, `skipLibCheck`, target `ES2023`
- [ ] **Step 3:** ESLint flat config ไฟล์เดียวที่ root: typescript-eslint `recommendedTypeChecked` ทุก package, `eslint-config-next` เฉพาะ `apps/web/**`, `eslint-config-prettier` ท้ายสุด / ignore `dist`, `.next`, `src/generated`
- [ ] **Step 4:** Prettier: `singleQuote`, `trailingComma: 'all'`, `printWidth: 100`, plugin tailwindcss / `.prettierignore` ใส่ `docs/` และ `CLAUDE.md` (ไม่ให้จัดรูปแบบเอกสารใหม่ทั้งไฟล์)
- [ ] **Step 5:** `pnpm install` แล้ว `pnpm approve-builds` อนุญาตเฉพาะ package ที่ต้องรัน script (prisma, @prisma/engines, esbuild, sharp) / `pnpm format:check` ต้องผ่าน
- [ ] **Step 6:** Commit `chore: set up pnpm monorepo with eslint and prettier`

### Task 2: `packages/shared`

**Files:**
- Create: `packages/shared/package.json` (ชื่อ `@expense/shared`, `"type": "module"`), `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`
- Create: `packages/shared/src/date.ts`, `packages/shared/src/auth.schema.ts`
- Test: `packages/shared/src/date.test.ts`, `packages/shared/src/auth.schema.test.ts` (Vitest)

**Interfaces:**
- Produces: `APP_TIME_ZONE = 'Asia/Bangkok'`, `todayInBangkok(now?: Date): string` (`"YYYY-MM-DD"`), `emailSchema` (Zod, output เป็น string)

- [ ] **Step 1: เขียน test ที่ยัง fail**

```ts
test.each([
  ['2026-11-30T16:59:59Z', '2026-11-30'], // 23:59 ไทย
  ['2026-11-30T17:30:00Z', '2026-12-01'], // 00:30 ไทย (ตัวอย่างใน erd D2)
  ['2026-12-31T17:00:00Z', '2027-01-01'], // ข้ามปี
])('%s -> %s', (instant, expected) => {
  expect(todayInBangkok(new Date(instant))).toBe(expected);
});

expect(emailSchema.parse(' Test@Mail.com ')).toBe('test@mail.com');
expect(emailSchema.safeParse('abc').success).toBe(false);
expect(emailSchema.safeParse(`${'a'.repeat(250)}@mail.com`).success).toBe(false); // เกิน 254
```

- [ ] **Step 2:** `pnpm --filter @expense/shared test` ต้อง FAIL
- [ ] **Step 3:** เขียน `todayInBangkok` ด้วย `Intl.DateTimeFormat(...).formatToParts` + `APP_TIME_ZONE` (ไม่บวก 7 ชั่วโมงเอง ไม่เพิ่ม library) / `emailSchema`: trim, lowercase แล้วค่อยตรวจรูปแบบและ max 254
- [ ] **Step 4:** test ผ่านทั้งตอนรันปกติและ `TZ=America/New_York pnpm --filter @expense/shared test` (ผลต้องไม่ขึ้นกับ timezone ของเครื่อง)
- [ ] **Step 5:** Commit `feat(shared): add Bangkok date util and email schema`

### Task 3: docker-compose + โครง `apps/api`

**Files:**
- Create: `docker-compose.yml`, `apps/api/.env.example`, `apps/web/.env.example`
- Create: `apps/api/{package.json,tsconfig.json,tsconfig.build.json,nest-cli.json,jest.config.js}`, `apps/api/src/main.ts`, `apps/api/src/app.module.ts`, `apps/api/src/config/env.ts`
- Test: `apps/api/src/config/env.spec.ts`

**Interfaces:**
- Produces: `validateEnv(raw: Record<string, unknown>): Env` โดย `Env = { NODE_ENV: 'development' | 'test' | 'production'; PORT: number; DATABASE_URL: string; WEB_ORIGIN: string }`

- [ ] **Step 1:** `docker-compose.yml`: service `db` image `postgres:18.7`, port `${DB_PORT:-5432}` (เครื่องนี้มี Postgres อื่นใช้ 5432 อยู่), healthcheck `pg_isready`, named volume ที่ `/var/lib/postgresql` (image 18 ขึ้นไปใช้ path นี้ ไม่ใช่ `/var/lib/postgresql/data`)
- [ ] **Step 2:** test ของ `validateEnv` ที่ยัง fail: ไม่มี `DATABASE_URL` → throw ข้อความที่มีคำว่า `DATABASE_URL` / ไม่มี `PORT` → ได้ `4000`
- [ ] **Step 3:** Nest แบบ CommonJS / script test = `NODE_OPTIONS=--experimental-vm-modules jest` / `ConfigModule.forRoot({ isGlobal: true, validate: validateEnv })`
- [ ] **Step 4:** test ผ่าน และ `pnpm --filter api build` ผ่าน / ยังไม่มี endpoint ใน Phase 0
- [ ] **Step 5:** Commit `feat(api): scaffold NestJS app with validated env and postgres compose`

### Task 4: Prisma schema + migration

**Files:**
- Create: `apps/api/prisma.config.ts`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/<timestamp>_init/migration.sql`
- Create: `apps/api/src/prisma/prisma.module.ts`, `apps/api/src/prisma/prisma.service.ts`
- Test: `apps/api/test/schema.int-spec.ts` (รันกับ database แยก `expense_test`)

**Interfaces:**
- Produces: `PrismaService extends PrismaClient` (ใช้ `PrismaPg` adapter, disconnect ตอน module ปิด) / client ที่ `apps/api/src/generated/prisma` (gitignore, สร้างด้วย `prisma generate`, generator `prisma-client`, `moduleFormat = "cjs"`)

- [ ] **Step 1:** เขียน `schema.prisma` ตาม erd ข้อ 2–4 ตรงทุก field: 10 enum, 10 model, ความยาว varchar/char, default, `@unique`, index ที่ erd ระบุ / `RefreshToken` ไม่มี `updatedAt`, `LineNotification` ไม่มีทั้ง `createdAt` และ `updatedAt`, `User` ไม่มี `deletedAt` / เขียน `onDelete: Restrict` กำกับทุก relation รวม optional (`paymentChannelId`, `aiCategoryId`, `transactionId` — ค่าเริ่มต้นของ Prisma คือ `SetNull`)
- [ ] **Step 2:** `prisma migrate dev --create-only --name init` แล้วต่อท้ายไฟล์ด้วย SQL นี้

```sql
-- Partial unique indexes (spec 8, erd D7/D9/D12)
CREATE UNIQUE INDEX "Category_userId_type_lower_name_active_key"
  ON "Category" ("userId", "type", lower("name")) WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "DefaultCategory_type_lower_name_active_key"
  ON "DefaultCategory" ("type", lower("name")) WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "PaymentChannel_userId_lower_name_active_key"
  ON "PaymentChannel" ("userId", lower("name")) WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "RecurringItem_userId_lower_name_active_key"
  ON "RecurringItem" ("userId", lower("name")) WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "RecurringOccurrence_item_dueDate_active_key"
  ON "RecurringOccurrence" ("recurringItemId", "dueDate") WHERE "deletedAt" IS NULL;

-- CHECK constraints (spec 11, erd D16)
ALTER TABLE "Category" ADD CONSTRAINT "Category_costType_check"
  CHECK (("type" = 'INCOME') = ("costType" IS NULL));
ALTER TABLE "DefaultCategory" ADD CONSTRAINT "DefaultCategory_costType_check"
  CHECK (("type" = 'INCOME') = ("costType" IS NULL));
ALTER TABLE "RecurringItem" ADD CONSTRAINT "RecurringItem_dueMonth_check"
  CHECK (("cycle" = 'MONTHLY') = ("dueMonth" IS NULL));
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_amount_check"
  CHECK ("amount" BETWEEN 0.01 AND 9999999.99);
ALTER TABLE "RecurringItem" ADD CONSTRAINT "RecurringItem_amount_check"
  CHECK ("amount" BETWEEN 0.01 AND 9999999.99);

-- Range checks (spec v2.30)
ALTER TABLE "RecurringItem" ADD CONSTRAINT "RecurringItem_dueDay_range_check"
  CHECK ("dueDay" BETWEEN 1 AND 31);
ALTER TABLE "RecurringItem" ADD CONSTRAINT "RecurringItem_dueMonth_range_check"
  CHECK ("dueMonth" BETWEEN 1 AND 12);
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_retryCount_check"
  CHECK ("retryCount" BETWEEN 0 AND 3);
```

- [ ] **Step 3:** เขียน integration test (ตรวจ error code ของ Prisma ตามที่ระบุ):
  - id ที่ได้เป็น UUID v7 (ตัวแรกของกลุ่มที่ 3 คือ `7`)
  - PaymentChannel `KBank` แล้ว `kbank` ของ user เดียวกัน → `P2002` / คนละ user → ได้
  - Category "ขนม" soft delete แล้วสร้าง "ขนม" ใหม่ → ได้ / "อื่นๆ" ทั้ง INCOME และ EXPENSE → ได้
  - DefaultCategory และ RecurringItem ชื่อซ้ำต่างตัวพิมพ์ → `P2002`
  - RecurringOccurrence `dueDate` ซ้ำในรายการเดียวกัน → `P2002` / อันเดิมถูก soft delete → ได้
  - INCOME ที่มี `costType`, EXPENSE ที่ไม่มี `costType`, MONTHLY ที่มี `dueMonth`, YEARLY ที่ไม่มี `dueMonth` → `P2039`
  - amount `0` และ `10000000` → `P2039` / `0.01` และ `9999999.99` → ได้
  - `dueDay` 0 และ 32, `dueMonth` 13, `retryCount` -1 และ 4 → `P2039` / `retryCount` 3 → ได้
  - query `pg_constraint` (`contype = 'f'`): FK ครบ 15 เส้น และ `confdeltype` เป็น `r` ทุกเส้น
  - Transaction `date` 2026-12-01 เขียนแล้วอ่านกลับได้ 2026-12-01
- [ ] **Step 4:** `prisma migrate dev` กับ database พัฒนา / `expense_test` สร้างด้วย `prisma migrate deploy` ก่อนรัน test ทุกครั้ง (**ห้าม `db push`**: index และ CHECK ที่เป็น raw SQL จะไม่ถูกสร้าง) / ล้างข้อมูลระหว่าง test ด้วย `TRUNCATE ... CASCADE` ยกเว้นตาราง `_prisma_migrations` และหยุดทันทีถ้าชื่อ database ไม่ใช่ `expense_test` / รัน test ให้ผ่าน
- [ ] **Step 5:** เช็ค index ไม่หาย: `prisma migrate dev --create-only --name drift_check` ต้องได้ `-- This is an empty migration.` แล้วลบโฟลเดอร์ `drift_check`
- [ ] **Step 6:** Commit `feat(api): add prisma schema and init migration`

### Task 5: `apps/web` + Tailwind theme + ปุ่ม

**Files:**
- Create: `apps/web/{package.json,tsconfig.json,next.config.ts,postcss.config.mjs,components.json,vitest.config.ts}`
- Create: `apps/web/app/globals.css`, `apps/web/app/layout.tsx`, `apps/web/app/page.tsx` (หน้าว่างชั่วคราว Landing จริงทำ Phase 1), `apps/web/lib/utils.ts`, `apps/web/components/ui/button.tsx`
- Test: `apps/web/components/ui/button.test.tsx`

**Interfaces:**
- Produces: class สี `ink`, `teal`, `success|warning|danger` + `-vivid|-strong`, `info`, `neutral` (+ `-foreground`), `ink-secondary`, `ink-muted`, `shadow-hard-sm|lg`, `font-display|heading|body` / `Button` props: `variant: 'primary' | 'secondary' | 'danger' | 'link' | 'icon'`, `loading?: boolean`, `loadingText?: string`

- [ ] **Step 1:** `globals.css`: `:root` เก็บค่าดิบตาม design-system ข้อ 1.1–1.3 → map ชื่อ shadcn ตามข้อ 7 #3 และชื่อที่เพิ่มเองตามข้อ 7 #4 → `@theme inline` / `--radius: 4px` / ไม่มี block `.dark`
- [ ] **Step 2:** ค่าที่ shadcn ต้องมีแต่ design-system ไม่ได้ระบุ: `--card`, `--popover`, `--secondary` = `#FFFFFF`, `--accent` = `#E3E8EF`, foreground ของทั้งสี่ = `navy-950`
- [ ] **Step 3:** `layout.tsx`: `next/font/google` Bangers 400, Kanit 600/800, IBM Plex Sans Thai 400/600 (Kanit และ Plex ใส่ subset `thai` + `latin`) / `lang="th"` / `viewportFit: 'cover'` / ตัวแปรจาก next/font ชื่อ `--font-bangers`, `--font-kanit`, `--font-plex-thai` แล้ว `@theme inline` map เป็น `--font-display|heading|body`
- [ ] **Step 4:** test ของ `Button` ที่ยัง fail: `loading` → ปุ่ม disabled และแสดง `loadingText` / กดตอน `loading` ไม่เรียก `onClick` / ไม่ส่ง `type` → ได้ `type="button"`
- [ ] **Step 5:** เขียน `button.tsx` ตาม design-system ข้อ 3.1 #4–8, 3.3, 5.1: หลัก + อันตรายเป็น `polygon(3% 0, 100% 6%, 97% 100%, 0 94%)` (4 มุม) แบบ 3 ชั้น (เงา / ขอบ / พื้น) สูง 48 px / รองเอียง −8° ตัวอักษรตรง สูง 44 px / focus ใช้ `outline-ink`
- [ ] **Step 6:** test + `next build` ผ่าน / เปิดที่กว้าง 360 px และ desktop ตรวจฟอนต์ไทยบนปุ่ม, ปุ่มครบทุกแบบ, focus ด้วยคีย์บอร์ด โดยใช้หน้าชั่วคราวที่ไม่ commit
- [ ] **Step 7:** `grep -rnE "#[0-9A-Fa-f]{6}" apps/web/app apps/web/components --include='*.tsx'` ต้องไม่เจอ
- [ ] **Step 8:** Commit `feat(web): scaffold Next.js app with design tokens and button`

### Task 6: README + ตรวจรวม

**Files:**
- Create: `README.md` (สิ่งที่ต้องมี, คัดลอก `.env`, `docker compose up -d`, migrate, `pnpm dev`, test)
- Modify: `docs/project-spec.md` ข้อ 13 (ติ๊ก Phase 0)

- [ ] **Step 1:** ทำตาม README ใน clone ใหม่ตั้งแต่ต้นจน `pnpm dev` เปิดได้ทั้งสองแอป
- [ ] **Step 2:** `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm format:check` ผ่านทั้งหมด
- [ ] **Step 3:** ไล่ checklist `docs/session-guide.md` ข้อ 4 (Prisma, id, วันที่, เงิน, อีเมล, สี)
- [ ] **Step 4:** Commit `docs: add README and mark phase 0 done`

---

## การตัดสินใจ (17 Dec 2026)

ทุกข้ออยู่ใน spec v2.29–v2.30 และ design-system ข้อ 7 แล้ว ยกเว้นค่าที่ใช้เฉพาะแผนนี้: `shared` ใช้ Vitest / web port 3000, api port 4000 / ชื่อ package `@expense/shared` / Prettier single quote, trailing comma, กว้าง 100

`design-test` อยู่ที่ `~/Downloads/design-test` ใช้เป็นตัวอ้างอิงของ `globals.css` / `layout.tsx` โดยยึดค่าจาก design-system
