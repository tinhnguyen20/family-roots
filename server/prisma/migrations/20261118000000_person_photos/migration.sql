-- Photos for the people in a tree, and the mark ("this person is me"). Additive only:
-- two new tables and one nullable column, so no existing row changes and nothing is
-- backfilled. Every membership starts with no mark.

-- AlterTable
ALTER TABLE "TreeMember" ADD COLUMN     "personId" TEXT;

-- CreateTable
CREATE TABLE "Photo" (
    "id" TEXT NOT NULL,
    "treeId" TEXT NOT NULL,
    "uploaderId" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhotoBytes" (
    "photoId" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,

    CONSTRAINT "PhotoBytes_pkey" PRIMARY KEY ("photoId")
);

-- Out of the row, with no compression attempt. The default (EXTENDED) would try to
-- compress every value first, which always fails on a JPEG and only costs CPU on each
-- write. Prisma's schema cannot say this, so it is written here by hand.
ALTER TABLE "PhotoBytes" ALTER COLUMN "bytes" SET STORAGE EXTERNAL;

-- CreateIndex
CREATE INDEX "Photo_treeId_idx" ON "Photo"("treeId");

-- CreateIndex
CREATE INDEX "Photo_uploaderId_createdAt_idx" ON "Photo"("uploaderId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TreeMember_personId_key" ON "TreeMember"("personId");

-- AddForeignKey
ALTER TABLE "TreeMember" ADD CONSTRAINT "TreeMember_personId_fkey" FOREIGN KEY ("personId") REFERENCES "Person"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "FamilyTree"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotoBytes" ADD CONSTRAINT "PhotoBytes_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "Photo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
