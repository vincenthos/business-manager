-- Stock item quality (new/used), defaulting to NEW for existing rows.
CREATE TYPE "StockQuality" AS ENUM ('NEW', 'USED');
ALTER TABLE "StockItem" ADD COLUMN "quality" "StockQuality" NOT NULL DEFAULT 'NEW';
