-- วิทยาเขต (campus) from the ทปอ. CSVs — nullable, filled by scripts/reconcile-tracks.ts
ALTER TABLE "Faculty" ADD COLUMN IF NOT EXISTS "campus" TEXT;
