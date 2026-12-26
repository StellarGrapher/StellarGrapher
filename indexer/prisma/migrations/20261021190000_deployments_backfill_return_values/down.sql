-- Loses recorded deployments, return values and any backfill checkpoint.
DROP TABLE "Contract";

ALTER TABLE "Invocation" DROP COLUMN "returnValue";

DROP TABLE "BackfillCursor";

ALTER TABLE "IndexerCursor" DROP COLUMN "paginationCursor";
