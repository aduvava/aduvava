CREATE TABLE "StudyGroupMessage" (
  "id" TEXT NOT NULL,
  "groupId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "content" VARCHAR(500) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudyGroupMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StudyGroupMessage_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "StudyGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StudyGroupMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "StudyGroupMessage_groupId_createdAt_id_idx" ON "StudyGroupMessage"("groupId","createdAt","id");
CREATE INDEX "StudyGroupMessage_userId_createdAt_idx" ON "StudyGroupMessage"("userId","createdAt");
