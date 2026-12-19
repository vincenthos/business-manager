-- Invoice lines copied from timeline entries were already deducted from
-- stock when the part/consumable was used on the job. Flagging them lets
-- invoice issue/void skip those lines instead of deducting twice.
ALTER TABLE "InvoiceItem" ADD COLUMN "preDeducted" BOOLEAN NOT NULL DEFAULT false;
