# แอปบัญชีรายรับรายจ่าย

เว็บแอปบันทึกรายรับรายจ่ายส่วนบุคคล ใช้บนมือถือเป็นหลัก

| โฟลเดอร์           | คืออะไร                                   |
| ----------------- | ---------------------------------------- |
| `apps/web`        | Next.js (หน้าเว็บ)                         |
| `apps/api`        | NestJS + Prisma (API)                    |
| `packages/shared` | Zod schema และ util ที่ web กับ api ใช้ร่วมกัน |
| `docs`            | spec, ERD, design system                 |

## สิ่งที่ต้องมี

- Node.js 24.15 ขึ้นไป (ใช้ major 24)
- pnpm 12
- Docker

## เริ่มใช้งาน

```bash
pnpm install

cp .env.example .env
cp apps/api/.env.example apps/api/.env

docker compose up -d --wait
pnpm --filter @expense/api exec prisma migrate deploy

pnpm dev
```

- เว็บ: http://localhost:3000
- API: http://localhost:4000

ถ้าเครื่องมี Postgres อื่นใช้ port 5432 อยู่ ให้เปลี่ยน `DB_PORT` ใน `.env` เช่น `5433` แล้วแก้ port ใน `DATABASE_URL` และ `TEST_DATABASE_URL` ของ `apps/api/.env` ให้ตรงกัน

## คำสั่งที่ใช้บ่อย

| คำสั่ง                                    | ทำอะไร                                    |
| --------------------------------------- | ----------------------------------------- |
| `pnpm test`                             | รัน test ทั้งหมด (ต้องเปิด Docker)             |
| `pnpm lint` / `pnpm typecheck`          | ตรวจโค้ด / ตรวจ type                       |
| `pnpm format`                           | จัดรูปแบบโค้ด                                |
| `pnpm build`                            | build ทุก package                          |
| `pnpm --filter @expense/api db:migrate` | สร้างและรัน migration หลังแก้ `schema.prisma` |

test ของ database ใช้ `expense_test` ซึ่งสร้างให้เองและ**ล้างข้อมูลทุกครั้ง** ไม่แตะ database ที่ใช้พัฒนา

ห้ามใช้ `prisma db push` เพราะจะไม่สร้าง index และ CHECK constraint ที่เขียนเป็น SQL ใน migration
