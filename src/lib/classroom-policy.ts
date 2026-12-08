
export function canManageClassroom(user: { id: string; role: string }, ownerId: string) {
  return user.id === ownerId && (user.role === "TEACHER" || user.role === "ADMIN");
}
export function classroomScoreStart(approvedAt: Date, assignedAt: Date) {
  return new Date(Math.max(approvedAt.getTime(), assignedAt.getTime()));
}
export function validClassroomInvite(code: string) {
  return /^[a-f0-9]{48}$/.test(code);
}
