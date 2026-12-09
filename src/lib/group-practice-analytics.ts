export type PracticeQuestion = {
  id: string; position: number; type: string;
  answerOptions: { id: string; label: string }[];
};
export type PracticeAttempt = {
  id: string; userId: string;
  answers: { questionId: string; value: unknown; isCorrect: boolean | null }[];
};

export function hasPracticeAnswer(value: unknown) {
  if (value === null || value === undefined) return false;
  if (typeof value === "object") return Object.values(value).some((v) => typeof v === "boolean");
  return String(value).trim().length > 0;
}

// Input ordered by submission time then id. Each person contributes at most once per round.
export function buildPracticeAnalytics(questions: PracticeQuestion[], attempts: PracticeAttempt[], round: number) {
  const byUser = new Map<string, PracticeAttempt[]>();
  for (const attempt of attempts) {
    const items = byUser.get(attempt.userId) ?? [];
    items.push(attempt);
    byUser.set(attempt.userId, items);
  }
  const rounds = Math.max(0, ...Array.from(byUser.values(), (items) => items.length));
  const selected = Array.from(byUser.values()).flatMap((items) => items[round - 1] ? [items[round - 1]] : []);
  const maps = selected.map((attempt) => ({ userId: attempt.userId, answers: new Map(attempt.answers.map((answer) => [answer.questionId, answer])) }));
  const rows = questions.map((question) => {
    let correct = 0, wrong = 0, skipped = 0, pending = 0;
    const wrongUsers: string[] = [];
    const options = question.type === "SINGLE_CHOICE" ? question.answerOptions.map((option) => ({ ...option, count: 0 })) : [];
    for (const { userId, answers } of maps) {
      const answer = answers.get(question.id);
      if (!answer || !hasPracticeAnswer(answer.value)) { skipped++; continue; }
      const option = options.find((item) => item.id === answer.value);
      if (option) option.count++;
      if (answer.isCorrect === true) correct++;
      else if (answer.isCorrect === false) { wrong++; wrongUsers.push(userId); }
      else pending++;
    }
    const answered = correct + wrong + pending;
    const graded = correct + wrong;
    return { ...question, correct, wrong, skipped, pending, answered, graded, wrongRate: graded ? wrong / graded : null, wrongUsers, options };
  });
  rows.sort((a, b) => (b.wrongRate ?? -1) - (a.wrongRate ?? -1) || b.wrong - a.wrong || a.position - b.position);
  return { participants: byUser.size, totalAttempts: attempts.length, rounds, selectedCount: selected.length, rows,
    memberRounds: Array.from(byUser, ([userId, items]) => ({ userId, count: items.length })) };
}
