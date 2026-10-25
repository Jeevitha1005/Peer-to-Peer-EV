-- Reliability hardening: the worker claims outbox rows (PROCESSING + locked_at, FOR UPDATE SKIP LOCKED)
-- and puts rows stuck in PROCESSING for more than 5 minutes back to PENDING.

-- AlterEnum
ALTER TYPE "email_status" ADD VALUE IF NOT EXISTS 'PROCESSING';

-- AlterTable
ALTER TABLE "email_outbox" ADD COLUMN "locked_at" TIMESTAMPTZ(6);
