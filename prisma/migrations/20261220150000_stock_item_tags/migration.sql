-- Free-form tags on stock items (e.g. car brand/model), stored comma-separated for now.
ALTER TABLE "StockItem" ADD COLUMN "tags" TEXT NOT NULL DEFAULT '';
