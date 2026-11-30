-- Quiz links. Additive only: one column with a default, so every existing link
-- is a plain link and nothing is backfilled.

-- AlterTable
ALTER TABLE "TreeInvite" ADD COLUMN     "quiz" BOOLEAN NOT NULL DEFAULT false;
