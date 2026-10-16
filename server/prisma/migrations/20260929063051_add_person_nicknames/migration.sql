-- AlterTable
ALTER TABLE "Person" ADD COLUMN     "nicknames" TEXT[] DEFAULT ARRAY[]::TEXT[];
