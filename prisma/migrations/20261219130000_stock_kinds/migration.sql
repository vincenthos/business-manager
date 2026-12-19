-- Option A inventory split: spare parts vs consumables (see discussion).
-- Adds StockKind + timeline/invoice CONSUMABLE values, per-item unit and
-- minimum-stock threshold, and decimal quantities (consumables are used in
-- fractional amounts, e.g. 3.5 L of oil; parts remain whole via app rules).

CREATE TYPE "StockKind" AS ENUM ('PART', 'CONSUMABLE');
ALTER TYPE "TimelineEntryType" ADD VALUE 'CONSUMABLE';
ALTER TYPE "InvoiceItemType" ADD VALUE 'CONSUMABLE';

ALTER TABLE "StockItem" ADD COLUMN "kind" "StockKind" NOT NULL DEFAULT 'PART';
ALTER TABLE "StockItem" ADD COLUMN "unit" TEXT NOT NULL DEFAULT 'pcs';
ALTER TABLE "StockItem" ADD COLUMN "minStock" DECIMAL(12,3) NOT NULL DEFAULT 0;

-- Backfill: items already categorized as Fluids are consumables.
UPDATE "StockItem" SET "kind" = 'CONSUMABLE' WHERE lower("category") = 'fluids';

ALTER TABLE "StockItem" ALTER COLUMN "quantity" TYPE DECIMAL(12,3) USING "quantity"::numeric(12,3);
ALTER TABLE "StockMovement" ALTER COLUMN "delta" TYPE DECIMAL(12,3) USING "delta"::numeric(12,3);
ALTER TABLE "StockMovement" ALTER COLUMN "balanceAfter" TYPE DECIMAL(12,3) USING "balanceAfter"::numeric(12,3);
ALTER TABLE "TimelineEntry" ALTER COLUMN "quantity" TYPE DECIMAL(12,3) USING "quantity"::numeric(12,3);
ALTER TABLE "InvoiceItem" ALTER COLUMN "quantity" TYPE DECIMAL(12,3) USING "quantity"::numeric(12,3);

CREATE INDEX "StockItem_kind_idx" ON "StockItem"("kind");
