ALTER TABLE "Attempt" ADD COLUMN "studyGroupId" TEXT;
CREATE INDEX "Attempt_studyGroupId_examId_status_submittedAt_idx" ON "Attempt"("studyGroupId", "examId", "status", "submittedAt");
