export const FREE_EXAM_ATTEMPT_LIMIT = 5;
export const EXAM_ATTEMPT_LIMIT_MESSAGE = "Bạn đã dùng hết 5 lượt làm đề miễn phí. Nâng cấp VIP để tiếp tục luyện đề và thi thử.";

export function freeExamAttemptsRemaining(startedCount: number) {
  return Math.max(0, FREE_EXAM_ATTEMPT_LIMIT - startedCount);
}

export function canStartExam(role: string, startedCount: number, hasVip: boolean) {
  return role === "ADMIN" || hasVip || freeExamAttemptsRemaining(startedCount) > 0;
}
