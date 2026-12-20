-- Review of 18 Dec 2026, finding 3: a TOTP code works once. The step of the last code that signed a person in.
-- AlterTable
ALTER TABLE "User" ADD COLUMN "totpLastStep" INTEGER;
