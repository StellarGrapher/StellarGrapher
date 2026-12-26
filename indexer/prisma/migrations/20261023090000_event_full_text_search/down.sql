DROP INDEX "ContractEventRecord_search_vector_idx";

DROP TRIGGER "ContractEventRecord_search_vector_trigger" ON "ContractEventRecord";
DROP FUNCTION "ContractEventRecord_search_vector_update"();

ALTER TABLE "ContractEventRecord" DROP COLUMN "search_vector";
