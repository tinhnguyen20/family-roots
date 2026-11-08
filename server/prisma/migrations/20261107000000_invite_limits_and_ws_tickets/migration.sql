-- Deploy with the server code that sets maxUses and expiresAt on every invite.
-- A server from before this migration creates invites with a null expiresAt,
-- which the NOT NULL below refuses.

-- AlterTable
ALTER TABLE "TreeInvite" ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "maxUses" INTEGER NOT NULL DEFAULT 10,
ADD COLUMN     "revokedAt" TIMESTAMP(3),
ADD COLUMN     "useCount" INTEGER NOT NULL DEFAULT 0;

-- Links made before invites expired were permanent. Give the ones relatives may
-- already hold a week and ten joins, the same as a new link, rather than
-- breaking them today or leaving them working for good.
UPDATE "TreeInvite" SET "expiresAt" = now() + interval '7 days' WHERE "expiresAt" IS NULL;
ALTER TABLE "TreeInvite" ALTER COLUMN "expiresAt" SET NOT NULL;

-- The default was only for the rows above. New invites state their own limit.
ALTER TABLE "TreeInvite" ALTER COLUMN "maxUses" DROP DEFAULT;

-- The owner is now protected by FamilyTree.ownerId, and the server finds them
-- through their membership. Before this an admin could demote the owner, so put
-- back the ADMIN membership an owner may have lost.
UPDATE "TreeMember" m SET "role" = 'ADMIN'
FROM "FamilyTree" t
WHERE m."treeId" = t."id" AND m."userId" = t."ownerId" AND m."role" <> 'ADMIN';

INSERT INTO "TreeMember" ("id", "treeId", "userId", "role", "joinedAt")
SELECT gen_random_uuid()::text, t."id", t."ownerId", 'ADMIN', now()
FROM "FamilyTree" t
WHERE NOT EXISTS (
  SELECT 1 FROM "TreeMember" m WHERE m."treeId" = t."id" AND m."userId" = t."ownerId"
);

-- CreateTable
CREATE TABLE "WsTicket" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "treeId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "sessionExpiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WsTicket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WsTicket_tokenHash_key" ON "WsTicket"("tokenHash");

-- CreateIndex
CREATE INDEX "WsTicket_expiresAt_idx" ON "WsTicket"("expiresAt");

-- AddForeignKey
ALTER TABLE "TreeInvite" ADD CONSTRAINT "TreeInvite_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WsTicket" ADD CONSTRAINT "WsTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WsTicket" ADD CONSTRAINT "WsTicket_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "FamilyTree"("id") ON DELETE CASCADE ON UPDATE CASCADE;
