-- Customer records: optional email and free-form notes.
ALTER TABLE "Customer" ADD COLUMN "email" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Customer" ADD COLUMN "notes" TEXT NOT NULL DEFAULT '';
