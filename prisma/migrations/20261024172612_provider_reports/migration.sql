-- CreateEnum
CREATE TYPE "report_reason" AS ENUM ('PAYEE_NAME_MISMATCH', 'CHARGER_NOT_WORKING', 'NOT_AVAILABLE_AT_SLOT', 'PAYMENT_NOT_ACKNOWLEDGED', 'UNSAFE_SETUP', 'OTHER');

-- CreateEnum
CREATE TYPE "report_status" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED', 'ACTION_TAKEN');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "email_template" ADD VALUE 'REPORT_RECEIVED_USER';
ALTER TYPE "email_template" ADD VALUE 'REPORT_FILED_PROVIDER';
ALTER TYPE "email_template" ADD VALUE 'REPORT_FILED_DEVELOPER';

-- CreateTable
CREATE TABLE "provider_reports" (
    "id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "reporter_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "reason" "report_reason" NOT NULL,
    "details" TEXT NOT NULL,
    "status" "report_status" NOT NULL DEFAULT 'OPEN',
    "developer_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(6),

    CONSTRAINT "provider_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "provider_reports_provider_id_status_idx" ON "provider_reports"("provider_id", "status");

-- CreateIndex
CREATE INDEX "provider_reports_status_created_at_idx" ON "provider_reports"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "provider_reports_booking_id_reporter_id_key" ON "provider_reports"("booking_id", "reporter_id");

-- AddForeignKey
ALTER TABLE "provider_reports" ADD CONSTRAINT "provider_reports_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_reports" ADD CONSTRAINT "provider_reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_reports" ADD CONSTRAINT "provider_reports_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ───────────── Hand-written SQL. Never let a later migration drop these. ─────────────
ALTER TABLE provider_reports ADD CONSTRAINT report_details_ck CHECK (char_length(details) BETWEEN 10 AND 500);
ALTER TABLE provider_reports ENABLE ROW LEVEL SECURITY;
