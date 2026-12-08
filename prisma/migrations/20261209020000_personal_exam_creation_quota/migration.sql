-- Retain a cumulative counter even when personal exams are later deleted.
ALTER TABLE "User" ADD COLUMN "personalExamCreatedCount" INTEGER NOT NULL DEFAULT 0;

-- Existing personal exams consume the available free slots; keep every exam intact.
UPDATE "User" AS u SET "personalExamCreatedCount" = counts.total
FROM (
  SELECT "ownerId", COUNT(*)::INTEGER AS total
  FROM "Exam"
  WHERE "ownerId" IS NOT NULL AND "code" LIKE 'USER-%'
  GROUP BY "ownerId"
) AS counts
WHERE u."id" = counts."ownerId";
