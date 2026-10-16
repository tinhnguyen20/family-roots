-- AlterTable
--
-- Additive: every existing person comes up unrecorded, which is a real value
-- rather than a gap. Nothing reads it but the two side labels on the canvas.
ALTER TABLE "Person" ADD COLUMN     "sex" TEXT NOT NULL DEFAULT '';
