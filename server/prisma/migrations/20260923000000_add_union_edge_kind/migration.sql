-- New enum values land in their own migration: Postgres refuses to use a value
-- added by the same transaction, and the backfill in the next migration uses it.

-- AlterEnum
ALTER TYPE "EdgeKind" ADD VALUE 'UNION';

-- AlterEnum
ALTER TYPE "EventKind" ADD VALUE 'EDGE_UPDATE';
