-- Plates become uppercase alphanumerics only (the dashes are display formatting),
-- and owner/vehicle text is uppercased. Fails loudly if two plates would collide.
DO $$
DECLARE
  dup text;
BEGIN
  SELECT string_agg(np, ', ') INTO dup FROM (
    SELECT upper(regexp_replace(plate, '[^A-Za-z0-9]', '', 'g')) AS np
    FROM "Vehicle"
    GROUP BY 1
    HAVING count(*) > 1
  ) d;
  IF dup IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot normalize plates - these would collide: %. Resolve them manually first.', dup;
  END IF;
END $$;

UPDATE "Vehicle" SET plate = upper(regexp_replace(plate, '[^A-Za-z0-9]', '', 'g'));
UPDATE "Vehicle" SET brand = upper(brand), type = upper(type), color = upper(color);
UPDATE "Customer" SET name = upper(name), address = upper(address);
