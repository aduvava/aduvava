ALTER TABLE "User" ADD COLUMN "examStartedCount" INTEGER NOT NULL DEFAULT 0;
UPDATE "User" AS u SET "examStartedCount" = a.total FROM (SELECT "userId", COUNT(*)::integer AS total FROM "Attempt" GROUP BY "userId") AS a WHERE u."id" = a."userId";
