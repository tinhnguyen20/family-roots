-- Sessions: every rotation of one sign-in shares a sessionId, and a session ends
-- 72 hours after sign-in however often it renews. Touches RefreshToken only.

-- Old chains cannot be linked, so each existing row is its own session.
ALTER TABLE "RefreshToken" ADD COLUMN "sessionId" TEXT;
UPDATE "RefreshToken" SET "sessionId" = "id";
ALTER TABLE "RefreshToken" ALTER COLUMN "sessionId" SET NOT NULL;

CREATE INDEX "RefreshToken_sessionId_idx" ON "RefreshToken"("sessionId");

-- Sessions already open end within 72 hours of their last renewal, rather than
-- running on to the 30 days they were given.
UPDATE "RefreshToken"
SET "expiresAt" = LEAST("expiresAt", "createdAt" + interval '72 hours')
WHERE "revokedAt" IS NULL;
