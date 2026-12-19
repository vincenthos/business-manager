-- Backfill: existing fluid items become the new OIL kind so they show under
-- the Oil tab/picker without re-entering them by hand.
UPDATE "StockItem"
SET "kind" = 'OIL'
WHERE lower("name" || ' ' || "category") LIKE '%oil%'
   OR lower("name" || ' ' || "category") LIKE '%oli%'
   OR lower("name" || ' ' || "category") LIKE '%fluid%';
