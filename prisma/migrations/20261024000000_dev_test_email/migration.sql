-- Developer console "Send test email" goes through the outbox like every other email.
ALTER TYPE "email_template" ADD VALUE IF NOT EXISTS 'DEV_TEST';
