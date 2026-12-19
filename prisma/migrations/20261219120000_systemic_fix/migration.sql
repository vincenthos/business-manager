-- Systemic fix migration (see plans/Architectural-and-Systemic-Fix-Plan.md, Phases 3+6).
-- NOT YET APPLIED to any database. Apply with `npm run db:deploy` after:
--   1. stopping the dev server (Windows Prisma DLL lock),
--   2. backing up / branching the target database,
--   3. reviewing this SQL.
-- Until deployed, the application enforces the same invariants in the service layer.

-- 1. Preserve the stock movement ledger: deleting a StockItem that has
--    movements must be RESTRICTed, not cascaded away.
ALTER TABLE "StockMovement" DROP CONSTRAINT "StockMovement_stockItemId_fkey";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_stockItemId_fkey"
  FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 2. Real FK for StockMovement.createdById (was a bare string).
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. Indexes for audit-by-entity lookups, movement refs, timeline ordering.
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");
CREATE INDEX "StockMovement_refType_refId_idx" ON "StockMovement"("refType", "refId");
CREATE INDEX "TimelineEntry_createdAt_idx" ON "TimelineEntry"("createdAt");

-- 4. DB-level invariants (backstop behind Zod/service validation).
ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_quantity_nonnegative"
  CHECK ("quantity" >= 0);
ALTER TABLE "StockItem" ADD CONSTRAINT "StockItem_price_nonnegative"
  CHECK ("price" >= 0);
ALTER TABLE "TimelineEntry" ADD CONSTRAINT "TimelineEntry_minutes_positive"
  CHECK ("minutes" IS NULL OR "minutes" > 0);
ALTER TABLE "TimelineEntry" ADD CONSTRAINT "TimelineEntry_quantity_positive"
  CHECK ("quantity" >= 1);
ALTER TABLE "TimelineEntry" ADD CONSTRAINT "TimelineEntry_unitPrice_nonnegative"
  CHECK ("unitPrice" >= 0);
ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_quantity_positive"
  CHECK ("quantity" >= 1);
ALTER TABLE "InvoiceItem" ADD CONSTRAINT "InvoiceItem_money_nonnegative"
  CHECK ("unitPrice" >= 0 AND "total" >= 0);
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_money_nonnegative"
  CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "tax" >= 0 AND "total" >= 0);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_amount_positive"
  CHECK ("amount" > 0);
ALTER TABLE "StandardPrice" ADD CONSTRAINT "StandardPrice_price_nonnegative"
  CHECK ("price" >= 0);
