-- New enum values land in their own migration: Postgres refuses to use a value
-- added by the same transaction. Deploy and apply this before any server code
-- that emits PERSON_POSITIONS_UPDATE, or eventLog.create will fail on it.

-- AlterEnum
ALTER TYPE "EventKind" ADD VALUE 'PERSON_POSITIONS_UPDATE';
