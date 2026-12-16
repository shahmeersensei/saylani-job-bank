-- Job location pin is optional (2026-12-09, owner decision): a job goes
-- live on the address text the verifier typed — address + city is enough,
-- no map pin required. The geography column becomes nullable; existing
-- pins are untouched, and new rows store NULL when the geocoder found no
-- match for the typed address. Nothing reads the pin for matching (the
-- matcher is city-wide), and the job view already types it as nullable.
ALTER TABLE "job_locations" ALTER COLUMN "location" DROP NOT NULL;
