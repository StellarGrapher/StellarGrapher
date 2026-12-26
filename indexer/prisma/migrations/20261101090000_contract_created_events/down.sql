-- The dropped values stay readable in the "value" JSON of `contract_created` rows.
ALTER TABLE "ContractEventRecord" DROP COLUMN "deployer",
DROP COLUMN "salt",
DROP COLUMN "wasmHash";
