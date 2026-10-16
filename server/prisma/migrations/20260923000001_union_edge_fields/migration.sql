-- AlterTable
ALTER TABLE "RelationEdge" ADD COLUMN     "unionKind" TEXT,
ADD COLUMN     "since" TEXT,
ADD COLUMN     "until" TEXT;

-- Every spouse edge was a marriage in all but name. SPOUSE stays in the enum
-- (Postgres cannot drop a value) but no row uses it after this.
UPDATE "RelationEdge" SET "kind" = 'UNION', "unionKind" = 'marriage' WHERE "kind" = 'SPOUSE';
