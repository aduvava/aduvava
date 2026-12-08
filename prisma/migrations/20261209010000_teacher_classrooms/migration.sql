
CREATE TYPE "ClassroomMemberStatus" AS ENUM ('PENDING', 'APPROVED');
CREATE TABLE "TeacherClassroom" (
 "id" TEXT NOT NULL, "ownerId" TEXT NOT NULL, "name" VARCHAR(100) NOT NULL,
 "subject" VARCHAR(80) NOT NULL, "description" VARCHAR(500) NOT NULL DEFAULT '',
 "inviteCode" VARCHAR(64) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "TeacherClassroom_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "TeacherClassroom_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TeacherClassroom_inviteCode_key" ON "TeacherClassroom"("inviteCode");
CREATE INDEX "TeacherClassroom_ownerId_createdAt_idx" ON "TeacherClassroom"("ownerId","createdAt");
CREATE TABLE "ClassroomMembership" (
 "id" TEXT NOT NULL, "classroomId" TEXT NOT NULL, "userId" TEXT NOT NULL,
 "status" "ClassroomMemberStatus" NOT NULL DEFAULT 'PENDING',
 "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "approvedAt" TIMESTAMP(3),
 CONSTRAINT "ClassroomMembership_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "ClassroomMembership_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "TeacherClassroom"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "ClassroomMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClassroomMembership_classroomId_userId_key" ON "ClassroomMembership"("classroomId","userId");
CREATE INDEX "ClassroomMembership_userId_status_idx" ON "ClassroomMembership"("userId","status");
CREATE TABLE "ClassroomAssignment" (
 "id" TEXT NOT NULL, "classroomId" TEXT NOT NULL, "examId" TEXT NOT NULL,
 "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "ClassroomAssignment_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "ClassroomAssignment_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "TeacherClassroom"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "ClassroomAssignment_examId_fkey" FOREIGN KEY ("examId") REFERENCES "Exam"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ClassroomAssignment_classroomId_examId_key" ON "ClassroomAssignment"("classroomId","examId");
CREATE INDEX "ClassroomAssignment_examId_idx" ON "ClassroomAssignment"("examId");
