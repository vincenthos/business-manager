-- Oil as its own stock kind (stock items only; separate migration backfills data
-- because a new enum value cannot be used in the transaction that adds it).
ALTER TYPE "StockKind" ADD VALUE 'OIL';
