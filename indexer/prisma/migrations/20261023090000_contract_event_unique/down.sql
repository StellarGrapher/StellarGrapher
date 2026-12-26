DROP INDEX "ContractEventRecord_contractId_ledger_eventIndex_idx";

ALTER TABLE "ContractEventRecord" DROP COLUMN "eventIndex";
