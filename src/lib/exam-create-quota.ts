export const FREE_STUDENT_EXAM_LIMIT = 2;

export function freeStudentExamRemaining(createdCount: number) {
  return Math.max(0, FREE_STUDENT_EXAM_LIMIT - createdCount);
}

export function canCreatePersonalExam(role: string, createdCount: number, hasVip: boolean) {
  return role === "TEACHER" || role === "ADMIN" || hasVip || freeStudentExamRemaining(createdCount) > 0;
}

export const STUDENT_EXAM_LIMIT_MESSAGE = "Bạn đã sử dụng hết 2 lượt tạo đề miễn phí. Nâng cấp VIP để tiếp tục tạo đề.";
