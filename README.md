# จดหน่อย - บัญชีรายรับรายจ่าย

เว็บแอปบันทึกรายรับรายจ่ายส่วนบุคคล ออกแบบให้จดได้เร็วบนมือถือ สแกนสลิปให้ AI กรอกให้ และเตือนรายการประจำทาง LINE

<p>
  <img src="docs/screenshots/readme/home.png" width="180" alt="หน้า Home">
  <img src="docs/screenshots/readme/slip.png" width="180" alt="หน้ายืนยันสลิปที่ AI กรอกให้">
  <img src="docs/screenshots/readme/dashboard.png" width="180" alt="หน้าสรุปภาพรวม">
  <img src="docs/screenshots/readme/history.png" width="180" alt="หน้าประวัติรายการ">
</p>

ภาพทั้งหมดใช้ข้อมูลสมมติ

## ทำอะไรได้บ้าง

| ฟีเจอร์             | รายละเอียด                                                              |
| ----------------- | ---------------------------------------------------------------------- |
| บันทึกรายการ        | ใส่จำนวนเงิน เลือกหมวด แล้วบันทึก กดซ้ำตอนเน็ตช้าก็ไม่ได้รายการซ้ำ                  |
| สแกนสลิป           | อัปโหลดรูป (R2) ให้ Claude อ่านยอด วันที่ ร้าน และหมวด แล้วผู้ใช้ตรวจก่อนบันทึก       |
| รายการประจำ       | รายเดือนหรือรายปี ลงบัญชีให้เอง (AUTO) หรือเตือนให้จ่าย (REMIND) พร้อมแจ้งทาง LINE |
| ค้นหา และสรุปภาพรวม | กรองตามวันที่ ประเภท หมวด ช่องทาง คำค้น / สรุปรายเดือน 5 ส่วน                  |
| หมวดและช่องทางจ่าย  | เพิ่ม แก้ ลบ โดยลบหมวดแล้วรายการเดิมย้ายไปหมวดที่เลือก                          |
| ผู้ดูแล (ADMIN)      | สถิติรวม ระงับหรือเปิดบัญชี จัดการหมวดตั้งต้น มองไม่เห็นข้อมูลการเงินของผู้ใช้            |

มี 2 role: **USER** สมัครผ่านหน้าเว็บ และ **ADMIN** สร้างจากคำสั่ง seed เท่านั้น

## สถาปัตยกรรม

```mermaid
flowchart LR
  B[เบราว์เซอร์ / PWA]
  W["apps/web<br/>Next.js + Auth.js"]
  A["apps/api<br/>NestJS"]
  D[(PostgreSQL)]
  R[Cloudflare R2<br/>รูปสลิป]
  C[Claude API<br/>อ่านสลิป]
  L[LINE<br/>แจ้งเตือน]
  B -- หน้าเว็บ, login, ต่ออายุ token --> W
  B -- ข้อมูล + access token --> A
  W -- login, ต่ออายุ token --> A
  A -- Prisma --> D
  A --> R
  A --> C
  A <--> L
```

| โฟลเดอร์           | คืออะไร                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `apps/web`        | Next.js App Router, Tailwind, shadcn/ui, TanStack Query                                  |
| `apps/api`        | NestJS แยก module ตามเรื่อง, Prisma, งานตั้งเวลา                                             |
| `packages/shared` | Zod schema, type และ util ที่ web กับ api ใช้ร่วมกัน                                           |
| `docs`            | [spec](docs/project-spec.md), [ERD](docs/erd.md), [design system](docs/design-system.md) |

เรื่องที่ควรรู้ก่อนอ่านโค้ด

- **Token:** api เป็นฝ่ายออกและตรวจฝ่ายเดียว access token (JWT) อายุ 15 นาที ส่วน refresh token อยู่ใน cookie ที่เข้ารหัสและ JavaScript อ่านไม่ได้ ใช้แล้วหมุนใบใหม่ทุกครั้ง
- **สิทธิ์:** `apps/web/proxy.ts` พาไปหน้าที่ถูกตาม role แต่ตัวกันข้อมูลจริงคือ api ซึ่งตรวจ role และเจ้าของข้อมูลทุกคำขอ
- **การตรวจข้อมูล:** หน้าเว็บและ api ใช้ Zod schema ชุดเดียวกันจาก `packages/shared`
- **การลบ:** ใช้ soft delete ทั้งหมด (`deletedAt`)
- **เงินและวันที่:** เงินเป็น `Decimal(12,2)` ไม่คำนวณด้วย float และ "วันนี้" คิดตามเวลาไทยเสมอ

## เริ่มใช้งานจาก clone ใหม่

ต้องมี Node.js 24.24 ขึ้นไป (major 24), pnpm 12 และ Docker

```bash
git clone https://github.com/Atherz413/Expense-app.git
cd Expense-app
pnpm install

cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

เติมค่าที่ว่างก่อนเปิด (สร้าง secret แต่ละตัวด้วย `openssl rand -base64 32`)

| ไฟล์             | ต้องเติม                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `apps/api/.env` | `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_SECRET`, `INTERNAL_API_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` |
| `apps/web/.env` | `AUTH_SECRET` และ `INTERNAL_API_SECRET` **ค่าเดียวกับของ api**                                         |

R2, Claude และ LINE เว้นว่างไว้ก่อนได้ (ดู [ถ้าไม่ได้ตั้งค่า](#ถ้าไม่ได้ตั้งค่า))

```bash
pnpm build:shared
docker compose up -d --wait
pnpm --filter @expense/api exec prisma migrate deploy
pnpm --filter @expense/api db:seed
pnpm dev
```

| เปิดที่                         | คืออะไร                                          |
| ---------------------------- | ----------------------------------------------- |
| http://localhost:3000        | เว็บ                                             |
| http://localhost:4000/docs   | Swagger ของทุก endpoint                          |
| http://localhost:4000/health | เช็คว่า api เปิดอยู่ (ไม่ต้อง login และไม่แตะ database) |

- `db:seed` สร้างบัญชี ADMIN จาก `ADMIN_*` และหมวดตั้งต้น 20 หมวด รันซ้ำได้โดยไม่ทับข้อมูลเดิม
- ลองใน Swagger: เรียก `POST /auth/sign-up` แล้วนำ `accessToken` ไปใส่ที่ปุ่ม Authorize
- ถ้า port 5432 ไม่ว่าง ให้เปลี่ยน `DB_PORT` ใน `.env` แล้วแก้ port ใน `DATABASE_URL` และ `TEST_DATABASE_URL` ของ `apps/api/.env` ให้ตรงกัน

## ตัวแปร env

ไฟล์ `.env` ไม่อยู่ใน git ตัวอย่างอยู่ใน `.env.example` ของแต่ละโฟลเดอร์

### `.env` ที่ root

| ชื่อ        | จำเป็น | คืออะไร                                  |
| --------- | ----- | --------------------------------------- |
| `DB_PORT` | ไม่    | port ของ Postgres ใน Docker ไม่ตั้ง = 5432 |

### `apps/api/.env`

| ชื่อ                                                                       | จำเป็น         | คืออะไร / เอามาจากไหน                                                              |
| ------------------------------------------------------------------------ | ------------- | --------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                           | ใช่            | ที่อยู่ของ PostgreSQL                                                                 |
| `WEB_ORIGIN`                                                             | ใช่            | ที่อยู่ของเว็บ เป็นที่เดียวที่เรียก api จากเบราว์เซอร์ได้ และใช้ทำลิงก์ใน LINE                      |
| `JWT_ACCESS_SECRET`                                                      | ใช่            | ใช้เซ็น access token อย่างน้อย 32 ตัว                                                  |
| `REFRESH_TOKEN_SECRET`                                                   | ใช่            | ใช้คำนวณ refresh token ใบถัดไป ห้ามซ้ำกับตัวบน                                          |
| `INTERNAL_API_SECRET`                                                    | ใช่            | รู้กันแค่ api กับ server ของเว็บ ต้องตรงกันทั้งสองฝั่ง                                        |
| `NODE_ENV`, `PORT`                                                       | ไม่            | ไม่ตั้ง = `development`, `4000`                                                      |
| `TRUST_PROXY_HOPS`                                                       | ไม่            | จำนวน proxy ที่อยู่หน้า api ในเครื่องตัวเอง = 0                                           |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`                            | ตอน `db:seed` | บัญชี ADMIN รหัสผ่าน 6 ตัวขึ้นไป มีตัวเลขและตัวพิมพ์ใหญ่                                       |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | ไม่            | Cloudflare dashboard → R2 ใช้ token แบบ Object Read & Write กับ bucket ที่เป็น private |
| `ANTHROPIC_API_KEY`                                                      | ไม่            | Claude Console → API keys                                                         |
| `LINE_CHANNEL_SECRET`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_BASIC_ID`      | ไม่            | LINE Developers Console ของ Messaging API channel                                 |
| `RECEIPT_DAILY_LIMIT`                                                    | ไม่            | จำนวนสลิปต่อคนต่อวัน ไม่ตั้ง = 50                                                        |
| `TEST_DATABASE_URL`                                                      | ตอนรัน test    | ชื่อ database ต้องเป็น `expense_test` เพราะ**ถูกล้างทุกครั้ง**                             |

### `apps/web/.env`

| ชื่อ                    | จำเป็น | คืออะไร                                                           |
| --------------------- | ----- | ---------------------------------------------------------------- |
| `API_URL`             | ใช่    | ที่อยู่ของ api เมื่อเรียกจาก server ของเว็บ                              |
| `NEXT_PUBLIC_API_URL` | ใช่    | ที่อยู่ของ api เมื่อเรียกจากเบราว์เซอร์ ฝังตอน build เปลี่ยนแล้วต้อง build ใหม่ |
| `AUTH_SECRET`         | ใช่    | ใช้เข้ารหัส cookie ของ session อย่างน้อย 32 ตัว                        |
| `INTERNAL_API_SECRET` | ใช่    | ค่าเดียวกับของ api                                                  |
| `TRUST_PROXY_HOPS`    | ไม่    | จำนวน proxy ที่อยู่หน้าเว็บ ในเครื่องตัวเอง = 0                           |

### ถ้าไม่ได้ตั้งค่า

| ขาด                 | ใช้ไม่ได้                      | ยังใช้ได้                                        |
| ------------------- | --------------------------- | --------------------------------------------- |
| `R2_*` ตัวใดตัวหนึ่ง    | อัปโหลดและดูรูปสลิป             | ส่วนอื่นทั้งหมด รวมบันทึกรายการเอง                   |
| `ANTHROPIC_API_KEY` | อ่านสลิปอัตโนมัติ                | อัปโหลดสลิปแล้วกรอกเอง (สถานะเป็น "อ่านไม่สำเร็จ")   |
| `LINE_*` ตัวใดตัวหนึ่ง  | ผูก LINE และแจ้งเตือน          | รายการประจำ การลงบัญชีให้เอง และตัวเลขเตือนบน Home |
| ตัวที่จำเป็นของ api     | api ไม่เปิด และบอกชื่อตัวแปรที่ขาด | -                                             |

## ติดตั้งบนหน้าจอมือถือ

แอปยังไม่ได้ deploy จึงต้องให้มือถือเปิดเว็บจากคอมพิวเตอร์ผ่าน Wi-Fi เดียวกันก่อน แทน `<IP>` ด้วย IP ของคอมพิวเตอร์

> **คำเตือน:** `http` ไม่เข้ารหัส คนใน Wi-Fi เดียวกันดักรหัสผ่านและ token ได้ ใช้เฉพาะ Wi-Fi ที่ไว้ใจ และใช้บัญชีทดสอบเท่านั้น

```bash
pnpm build:shared
WEB_ORIGIN=http://<IP>:3000 pnpm --filter @expense/api dev
NEXT_PUBLIC_API_URL=http://<IP>:4000 pnpm --filter @expense/web exec next dev --hostname <IP> --port 3000
```

รัน 2 คำสั่งหลังคนละหน้าต่าง แล้วเปิด `http://<IP>:3000/login` บนมือถือ

1. **อยู่ที่หน้าเข้าสู่ระบบ ยังไม่ต้อง login** ถ้า login ไว้แล้วให้ออกจากระบบก่อน ไม่งั้นแอปกับเบราว์เซอร์จะใช้ session เดียวกัน แล้วอาจหลุดพร้อมกันหนึ่งครั้ง
2. iPhone: Safari → ปุ่มแชร์ → "เพิ่มไปยังหน้าจอโฮม"
   Android: Chrome → เมนู ⋮ → เพิ่มลงในหน้าจอหลัก (ผ่าน `http` ได้แค่ทางลัด ไม่ใช่แอปเต็มจอ)
3. เปิด "จดหน่อย" จากหน้าจอโฮมแล้ว login

ทดสอบบน iPhone 15 (iOS 27) แล้ว ส่วน Android ยังไม่ได้ทดสอบกับเครื่องจริง

## Test และการตรวจโค้ด

| คำสั่ง                                                 | ทำอะไร                                                             |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| `pnpm test`                                          | test ทั้งหมด: Jest (api + PostgreSQL จริง) และ Vitest (ต้องเปิด Docker) |
| `pnpm test:layout`                                   | test หน้าตาใน Chromium จริงที่จอกว้าง 360 px                            |
| `pnpm --filter @expense/api test:db <ชื่อไฟล์>`         | test ที่ใช้ database เฉพาะไฟล์                                         |
| `pnpm lint` / `pnpm typecheck` / `pnpm format:check` | ตรวจโค้ด / type / รูปแบบ                                             |
| `pnpm build`                                         | build ทุก package                                                   |
| `pnpm --filter @expense/api db:migrate`              | สร้างและรัน migration หลังแก้ `schema.prisma`                          |

- `pnpm test` ใช้ database `expense_test` ซึ่งสร้างให้เองและ**ล้างข้อมูลทุกครั้ง** ไม่แตะ database ที่ใช้พัฒนา
- test ไม่เรียก R2, Claude หรือ LINE จริง แม้ตั้ง key ไว้
- ก่อนรัน `pnpm test:layout` ครั้งแรกให้ลง Chromium: `pnpm --filter @expense/web exec playwright install chromium`
- GitHub Actions รันชุดเดียวกันทุก PR ไม่ผ่านแล้ว merge ไม่ได้
- ห้ามใช้ `prisma db push` เพราะจะไม่สร้าง index และ CHECK constraint ที่เขียนเป็น SQL ใน migration

## ข้อจำกัดที่รู้

- ยังไม่ได้ deploy เป็นขั้นถัดไป (Vercel, Render, Neon ตาม [spec ข้อ 3](docs/project-spec.md))
- ใช้ offline ไม่ได้ และแจ้งเตือนผ่าน LINE เท่านั้น ไม่มี push notification
- งานตั้งเวลา (ลงบัญชี 00:05, แจ้ง LINE 09:00) รันใน api ถ้า api ปิดอยู่จะตามเก็บตอนเปิดครั้งถัดไป และส่ง LINE ย้อนหลังเฉพาะช่วง 09:00-20:59
- รันพร้อมกันได้ api เดียว เพราะคิวอัปโหลดและตัวนับ rate limit อยู่ใน memory
- ลิงก์จาก LINE เปิดในเบราว์เซอร์ ไม่ใช่แอปที่ติดตั้ง จึงอาจต้อง login ในเบราว์เซอร์อีกครั้ง
- โควต้าข้อความ LINE และเครดิต Claude ใช้ร่วมกันทุกบัญชี
- ยังไม่มีการรีเซ็ตรหัสผ่านที่ลืม
- `pnpm audit` เหลือระดับ moderate 4 และ low 1 ในเครื่องมือพัฒนา ส่วน package ที่ api และเว็บใช้ตอนรันจริงไม่มีรายการค้าง (เช็ค 29 Dec 2026)
