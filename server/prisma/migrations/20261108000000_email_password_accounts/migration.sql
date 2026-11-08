-- Email and password sign-in, beside phone. No backfill: every account that
-- exists today has a phone, no email and no confirm-by date, which is exactly
-- what the new columns default to, and the purge cannot select such a row.

-- CreateEnum
CREATE TYPE "EmailLinkPurpose" AS ENUM ('CONFIRM_EMAIL', 'RESET_PASSWORD');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "confirmBy" TIMESTAMP(3),
ADD COLUMN     "email" TEXT,
ADD COLUMN     "emailConfirmedAt" TIMESTAMP(3),
ADD COLUMN     "failedPasswordAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "passwordHash" TEXT,
ADD COLUMN     "passwordPausedUntil" TIMESTAMP(3),
ADD COLUMN     "reminderSentAt" TIMESTAMP(3),
ALTER COLUMN "phone" DROP NOT NULL;

-- An account with no way to sign in cannot exist.
ALTER TABLE "User" ADD CONSTRAINT "User_has_a_method"
  CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL);

-- An email address and a password always come together: they are one method.
ALTER TABLE "User" ADD CONSTRAINT "User_email_with_password"
  CHECK (("email" IS NULL) = ("passwordHash" IS NULL));

-- CreateTable
CREATE TABLE "EmailLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" "EmailLinkPurpose" NOT NULL,
    "address" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailLink_tokenHash_key" ON "EmailLink"("tokenHash");

-- CreateIndex
CREATE INDEX "EmailLink_userId_idx" ON "EmailLink"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_confirmBy_idx" ON "User"("confirmBy");

-- AddForeignKey
ALTER TABLE "EmailLink" ADD CONSTRAINT "EmailLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
