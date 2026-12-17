-- CreateEnum
CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('INCOME', 'EXPENSE');

-- CreateEnum
CREATE TYPE "CostType" AS ENUM ('FIXED', 'FLEXIBLE');

-- CreateEnum
CREATE TYPE "TransactionSource" AS ENUM ('MANUAL', 'RECEIPT', 'RECURRING', 'LINE', 'IMPORT');

-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'EXTRACTED', 'FAILED', 'CONFIRMED');

-- CreateEnum
CREATE TYPE "RecurringCycle" AS ENUM ('MONTHLY', 'YEARLY');

-- CreateEnum
CREATE TYPE "RecurringMode" AS ENUM ('AUTO', 'REMIND');

-- CreateEnum
CREATE TYPE "OccurrenceStatus" AS ENUM ('UPCOMING', 'PAID', 'OVERDUE', 'SKIPPED');

-- CreateEnum
CREATE TYPE "LineNotificationType" AS ENUM ('AUTO_PAID', 'DUE_IN_3_DAYS', 'DUE_TODAY', 'OVERDUE');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "passwordHash" VARCHAR(60) NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'USER',
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ(3),
    "lineUserId" VARCHAR(33),
    "lineLinkCode" CHAR(6),
    "lineLinkCodeExpiresAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RefreshToken" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" CHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefreshToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DefaultCategory" (
    "id" UUID NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "type" "TransactionType" NOT NULL,
    "costType" "CostType",
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "DefaultCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "type" "TransactionType" NOT NULL,
    "costType" "CostType",
    "isProtected" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentChannel" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "PaymentChannel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "TransactionType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "date" DATE NOT NULL,
    "note" VARCHAR(200),
    "categoryId" UUID NOT NULL,
    "paymentChannelId" UUID,
    "source" "TransactionSource" NOT NULL DEFAULT 'MANUAL',
    "importBatchId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Receipt" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "imageKey" VARCHAR(255) NOT NULL,
    "status" "ReceiptStatus" NOT NULL DEFAULT 'UPLOADED',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "aiAmount" DECIMAL(12,2),
    "aiDate" DATE,
    "aiMerchant" VARCHAR(200),
    "aiCategoryId" UUID,
    "transactionId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringItem" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "categoryId" UUID NOT NULL,
    "paymentChannelId" UUID,
    "cycle" "RecurringCycle" NOT NULL,
    "dueDay" SMALLINT NOT NULL,
    "dueMonth" SMALLINT,
    "mode" "RecurringMode" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "RecurringItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringOccurrence" (
    "id" UUID NOT NULL,
    "recurringItemId" UUID NOT NULL,
    "dueDate" DATE NOT NULL,
    "status" "OccurrenceStatus" NOT NULL DEFAULT 'UPCOMING',
    "transactionId" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "deletedAt" TIMESTAMPTZ(3),

    CONSTRAINT "RecurringOccurrence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LineNotification" (
    "id" UUID NOT NULL,
    "occurrenceId" UUID NOT NULL,
    "type" "LineNotificationType" NOT NULL,
    "sentAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "LineNotification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_lineUserId_key" ON "User"("lineUserId");

-- CreateIndex
CREATE UNIQUE INDEX "User_lineLinkCode_key" ON "User"("lineLinkCode");

-- CreateIndex
CREATE UNIQUE INDEX "RefreshToken_tokenHash_key" ON "RefreshToken"("tokenHash");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- CreateIndex
CREATE INDEX "Transaction_userId_date_idx" ON "Transaction"("userId", "date");

-- CreateIndex
CREATE INDEX "Transaction_categoryId_idx" ON "Transaction"("categoryId");

-- CreateIndex
CREATE INDEX "Transaction_paymentChannelId_idx" ON "Transaction"("paymentChannelId");

-- CreateIndex
CREATE UNIQUE INDEX "Receipt_transactionId_key" ON "Receipt"("transactionId");

-- CreateIndex
CREATE INDEX "Receipt_userId_createdAt_idx" ON "Receipt"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Receipt_userId_status_idx" ON "Receipt"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "RecurringOccurrence_transactionId_key" ON "RecurringOccurrence"("transactionId");

-- CreateIndex
CREATE INDEX "RecurringOccurrence_status_dueDate_idx" ON "RecurringOccurrence"("status", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "LineNotification_occurrenceId_type_key" ON "LineNotification"("occurrenceId", "type");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentChannel" ADD CONSTRAINT "PaymentChannel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_paymentChannelId_fkey" FOREIGN KEY ("paymentChannelId") REFERENCES "PaymentChannel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_aiCategoryId_fkey" FOREIGN KEY ("aiCategoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Receipt" ADD CONSTRAINT "Receipt_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringItem" ADD CONSTRAINT "RecurringItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringItem" ADD CONSTRAINT "RecurringItem_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringItem" ADD CONSTRAINT "RecurringItem_paymentChannelId_fkey" FOREIGN KEY ("paymentChannelId") REFERENCES "PaymentChannel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringOccurrence" ADD CONSTRAINT "RecurringOccurrence_recurringItemId_fkey" FOREIGN KEY ("recurringItemId") REFERENCES "RecurringItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringOccurrence" ADD CONSTRAINT "RecurringOccurrence_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LineNotification" ADD CONSTRAINT "LineNotification_occurrenceId_fkey" FOREIGN KEY ("occurrenceId") REFERENCES "RecurringOccurrence"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===== เขียนเอง: Prisma schema เขียนส่วนนี้ไม่ได้ =====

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
