# จดหน่อย - บัญชีรายรับรายจ่าย

เว็บแอปบันทึกรายรับรายจ่ายส่วนบุคคล ใช้บนมือถือเป็นหลัก

| โฟลเดอร์           | คืออะไร                                   |
| ----------------- | ---------------------------------------- |
| `apps/web`        | Next.js (หน้าเว็บ)                         |
| `apps/api`        | NestJS + Prisma (API)                    |
| `packages/shared` | Zod schema และ util ที่ web กับ api ใช้ร่วมกัน |
| `docs`            | spec, ERD, design system                 |

## สิ่งที่ต้องมี

- Node.js 24.24 ขึ้นไป (ใช้ major 24)
- pnpm 12
- Docker

## เริ่มใช้งาน

```bash
pnpm install

cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
# เติมค่าที่ว่างใน .env ทั้งสองไฟล์ คำอธิบายอยู่ในไฟล์ (INTERNAL_API_SECRET ต้องเหมือนกัน)

docker compose up -d --wait
pnpm --filter @expense/api exec prisma migrate deploy
pnpm --filter @expense/api db:seed

pnpm dev
```

- เว็บ: http://localhost:3000
- API: http://localhost:4000 (Swagger: http://localhost:4000/docs)

`db:seed` สร้างบัญชี ADMIN จาก `ADMIN_*` ใน `apps/api/.env` และหมวดตั้งต้น 20 หมวด รันซ้ำได้โดยไม่ทับข้อมูลเดิม ส่วนผู้ใช้ทั่วไปสมัครผ่านหน้าเว็บ

ถ้าเครื่องมี Postgres อื่นใช้ port 5432 อยู่ ให้เปลี่ยน `DB_PORT` ใน `.env` เช่น `5433` แล้วแก้ port ใน `DATABASE_URL` และ `TEST_DATABASE_URL` ของ `apps/api/.env` ให้ตรงกัน

## คำสั่งที่ใช้บ่อย

| คำสั่ง                                    | ทำอะไร                                       |
| --------------------------------------- | -------------------------------------------- |
| `pnpm test`                             | รัน test ทั้งหมด (ต้องเปิด Docker)                |
| `pnpm test:layout`                      | test หน้าเว็บใน Chromium จริงที่ 360 px (ดูด้านล่าง) |
| `pnpm lint` / `pnpm typecheck`          | ตรวจโค้ด / ตรวจ type                          |
| `pnpm format`                           | จัดรูปแบบโค้ด                                   |
| `pnpm build`                            | build ทุก package                             |
| `pnpm --filter @expense/api db:migrate` | สร้างและรัน migration หลังแก้ `schema.prisma`    |

test ของ database ใช้ `expense_test` ซึ่งสร้างให้เองและ**ล้างข้อมูลทุกครั้ง** ไม่แตะ database ที่ใช้พัฒนา

`pnpm test:layout` ตรวจว่า Home / สรุปภาพรวม / ประวัติ ไม่ล้นจอกว้าง 360 px และไอคอน Home วาดสีเข้มทับเงา teal โดยรันใน browser จริง (Vitest browser mode + Playwright) แยกจาก `pnpm test` จึงไม่ต้องลง browser ถ้าไม่ได้รันคำสั่งนี้ ก่อนรันครั้งแรกให้ลง Chromium (~100 MB ครั้งเดียวต่อเครื่อง):

```bash
pnpm --filter @expense/web exec playwright install chromium
pnpm test:layout
```

ห้ามใช้ `prisma db push` เพราะจะไม่สร้าง index และ CHECK constraint ที่เขียนเป็น SQL ใน migration
