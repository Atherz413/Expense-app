# **ข้อกำหนด Personal Project**

**Full-stack Developer (Next.js & NestJS)**

## **1\. วัตถุประสงค์ (Objective)**

เพื่อทดสอบทักษะการพัฒนาเว็บแอปพลิเคชันแบบ **Full-stack**  
 โดยเน้นในด้าน:

* โครงสร้างระบบ (System Design)  
* การจัดการข้อมูล (Data Management)  
* ความปลอดภัยเบื้องต้น (Basic Security)  
* การออกแบบ API (API Design)  
* การออกแบบฐานข้อมูล (Database Design)  
* การตรวจสอบข้อมูลนำเข้า (Input Validation)  
* การจัดการข้อผิดพลาด (Error Handling)  
* การจัดการสิทธิ์ผู้ใช้ (Authorization)  
* ประสบการณ์ผู้ใช้ (User Experience)  
* การแสดงผลรองรับทุกอุปกรณ์ (Responsive Design)  
* คุณภาพโค้ด (Code Quality)  
* การใช้งาน Git (Version Control)  
* การเขียนเอกสารประกอบ (Documentation)

  ## **2\. เทคโนโลยีที่ใช้ (Tech Stack)**

* **Frontend:** Next.js  
* **UI Component:** เช่น (Shadcn/ui , MUI)  
* **Styling:** Tailwind CSS  
* **Form & Validation:** React Hook Form \+ Zod  
* **Data Fetching:** เช่น (TanStack Query , SWR , Axios)  
* **Backend:** NestJS  
* **Database:** PostgreSQL , MongoDB  
* **ORM:** Prisma  
* **Authentication:** JWT \+ Auth.js  
* **API Documentation:** Swagger (OpenAPI)  
* **Testing:** Jest, Vitest  
* **Version Control:** Git \+ GitHub

  ## **3\. ขอบเขตงานและเกณฑ์การผ่าน (Requirements)**

  ### **3.1 ระบบยืนยันตัวตน (Authentication)**

ต้องมีฟีเจอร์อย่างน้อยดังนี้:

* สมัครสมาชิก (Sign-up)  
* เข้าสู่ระบบ (Login)  
* ใช้ Session หรือ Token (เช่น JWT) ในการยืนยันตัวตน  
* มี Protected Routes (หน้าที่ต้อง Login เท่านั้นถึงเข้าได้)  
* มี Role อย่างน้อย 2 Role เช่น:  
  * User  
  * Admin

    ### **3.2 ระบบจัดการข้อมูล (CRUD Operations)**

* ต้องมีระบบ Create / Read / Update / Delete  
* แก้ไข/ลบข้อมูลได้  
* เมื่อลบข้อมูลหลัก ต้องจัดการข้อมูลที่เกี่ยวข้อง (Cascade หรือ Soft Delete)  
* หน้ารายการรองรับ Pagination  
* ต้องมีอย่างน้อย 2 ชุดข้อมูล (Entities) ไม่นับส่วน Auth (เช่น User, Role) ที่ครอบคลุม Business Flow ตั้งแต่ต้นจนจบ  
* แต่ละ Entity ต้องมีความสัมพันธ์กัน (เช่น One-to-Many)  
* มีสถานะ (Status) ที่เปลี่ยนไปตามขั้นตอนของ Flow  
  * เช่น:  
    * Task  
    * Post  
    * Comment  
    * File

    ### 

    ### **3.3 ฟีเจอร์หลักของระบบ (Core Features)**

ต้องมีอย่างน้อย **2 ฟีเจอร์หลัก** (ไม่นับ Auth)

ตัวอย่างฟีเจอร์ที่ใช้ได้:

* ระบบจัดการงาน (Task Management)  
* ระบบคอมเมนต์ (Comment System)  
* ระบบอัปโหลดไฟล์ (File Upload)  
* ระบบค้นหา (Search / Filter)

### **3.4 การเชื่อมต่อบริการภายนอก (Third-party Integration)**

* ต้องเชื่อมต่อ Third-party อย่างน้อย 3 Provider  
* แต่ละ Provider ต้องใช้ทำฟีเจอร์คนละประเภท ไม่ซ้ำกัน Third party ที่อยู่ในเนื้อหาเรียนจะไม่ถูกนับ  
* ตัวอย่าง: Login Google \+ Login LINE นับเป็น 1 Provider เท่านั้น เพราะเป็นฟีเจอร์ Login เหมือนกัน


**ตัวอย่าง Third-party :**

* **Social Login** — Google, LINE, GitHub  
* **File Storage** — AWS S3, Firebase Storage  
* **Email / Notification** — Resend, SendGrid, LINE Messaging API  
* **Payment** — Stripe, Omise  
* **Maps / Location** — Google Maps, Mapbox  
* **AI / Analytics** — OpenAI API, Google Analytics


  