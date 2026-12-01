-- What a PERSON_DELETE or EDGE_DELETE removed, so a restore no longer needs the
-- whole history of the person, which the retention worker now prunes.
ALTER TABLE "EventLog" ADD COLUMN "snapshot" JSONB;
