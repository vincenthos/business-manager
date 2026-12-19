-- Workshop lot capacity on shop settings, shown on the vehicles overview.
ALTER TABLE "ShopSettings" ADD COLUMN "lotCapacity" INTEGER NOT NULL DEFAULT 10;
