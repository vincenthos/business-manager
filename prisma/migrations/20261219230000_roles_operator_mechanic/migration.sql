-- Replace the two-value Role enum (ADMIN, USER) with ADMIN, OPERATOR, MECHANIC.
-- Existing USER accounts become OPERATOR; the column default becomes MECHANIC
-- (least privilege for newly created accounts).
ALTER TYPE "Role" RENAME TO "Role_old";
CREATE TYPE "Role" AS ENUM ('ADMIN', 'OPERATOR', 'MECHANIC');
ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User"
  ALTER COLUMN "role" TYPE "Role"
  USING (CASE WHEN "role"::text = 'USER' THEN 'OPERATOR' ELSE "role"::text END)::"Role";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'MECHANIC';
DROP TYPE "Role_old";
