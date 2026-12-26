-- The old unique key allows one row per (txHash, contractId, keyDisplay,
-- durability, changeType). Rows indexed since may repeat it, so keep only the
-- last change of each: it holds the value the transaction left behind.
DELETE FROM "StorageChange" AS older
USING "StorageChange" AS newer
WHERE older."txHash" = newer."txHash"
  AND older."contractId" = newer."contractId"
  AND older."keyDisplay" = newer."keyDisplay"
  AND older."durability" = newer."durability"
  AND older."changeType" = newer."changeType"
  AND older."changeIndex" < newer."changeIndex";

DROP INDEX "StorageChange_txHash_changeIndex_key";

ALTER TABLE "StorageChange" DROP COLUMN "changeIndex";

CREATE UNIQUE INDEX "StorageChange_txHash_contractId_keyDisplay_durability_chang_key" ON "StorageChange"("txHash", "contractId", "keyDisplay", "durability", "changeType");
