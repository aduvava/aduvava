
export function canManageClassroom(user: { id: string; role: string }, ownerId: string) {
  return user.id === ownerId && (user.role === "TEACHER" || user.role === "ADMIN");
}
export function classroomScoreStart(approvedAt: Date, assignedAt: Date) {
  return new Date(Math.max(approvedAt.getTime(), assignedAt.getTime()));
}
export function validClassroomInvite(code: string) {
  return /^[a-f0-9]{48}$/.test(code);
}

export const FREE_CLASSROOM_STUDENT_LIMIT = 5;
export const VIP_CLASSROOM_STUDENT_LIMIT = 500;

export function classroomStudentLimit(hasVip: boolean) {
  return hasVip ? VIP_CLASSROOM_STUDENT_LIMIT : FREE_CLASSROOM_STUDENT_LIMIT;
}

export function canApproveClassroomStudent(approvedCount: number, hasVip: boolean) {
  return approvedCount < classroomStudentLimit(hasVip);
}
