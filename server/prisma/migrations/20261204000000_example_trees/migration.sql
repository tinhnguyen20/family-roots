-- Example trees. Additive only: one column with a default, so every existing tree stays private.

-- AlterTable
ALTER TABLE "FamilyTree" ADD COLUMN     "isExample" BOOLEAN NOT NULL DEFAULT false;
