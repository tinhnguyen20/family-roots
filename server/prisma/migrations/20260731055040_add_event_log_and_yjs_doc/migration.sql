-- CreateEnum
CREATE TYPE "EventKind" AS ENUM ('PERSON_CREATE', 'PERSON_UPDATE', 'PERSON_DELETE', 'EDGE_CREATE', 'EDGE_DELETE', 'TREE_RENAME');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('PENDING', 'PROCESSED', 'FAILED');

-- CreateTable
CREATE TABLE "EventLog" (
    "id" TEXT NOT NULL,
    "treeId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "kind" "EventKind" NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "EventStatus" NOT NULL DEFAULT 'PENDING',
    "processedAt" TIMESTAMP(3),
    "failReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "YjsDoc" (
    "treeId" TEXT NOT NULL,
    "state" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "YjsDoc_pkey" PRIMARY KEY ("treeId")
);

-- CreateIndex
CREATE INDEX "EventLog_status_createdAt_idx" ON "EventLog"("status", "createdAt");

-- CreateIndex
CREATE INDEX "EventLog_treeId_status_idx" ON "EventLog"("treeId", "status");

-- AddForeignKey
ALTER TABLE "EventLog" ADD CONSTRAINT "EventLog_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "FamilyTree"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "YjsDoc" ADD CONSTRAINT "YjsDoc_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "FamilyTree"("id") ON DELETE CASCADE ON UPDATE CASCADE;
