-- Additive: existing accounts, attempts, and exam records are untouched.
CREATE TABLE "DailyAttendance" (
    "userId" TEXT NOT NULL,
    "day" VARCHAR(10) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DailyAttendance_pkey" PRIMARY KEY ("userId", "day"),
    CONSTRAINT "DailyAttendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
