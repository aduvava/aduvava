export type VocabularyWord = { term: string; meaning: string; pronunciation: string; example: string; partOfSpeech?: string };
export type VocabularyLesson = { id: string; title: string; chapterId: string; chapter: string; words: VocabularyWord[] };
export type VocabularyChapter = { id: string; title: string; lessons: VocabularyLesson[] };

// Group by the actual Admin chapter ID, not by title or the position of a lesson.
export function groupVocabularyChapters(lessons: readonly VocabularyLesson[]): VocabularyChapter[] {
  const chapters = new Map<string, VocabularyChapter>();
  for (const lesson of lessons) {
    let chapter = chapters.get(lesson.chapterId);
    if (!chapter) {
      chapter = { id: lesson.chapterId, title: lesson.chapter, lessons: [] };
      chapters.set(lesson.chapterId, chapter);
    }
    chapter.lessons.push(lesson);
  }
  return [...chapters.values()];
}

export function vocabularyChapterLessons(chapters: readonly VocabularyChapter[], chapterId: string | null): VocabularyLesson[] {
  return chapterId === null
    ? chapters.flatMap(chapter => chapter.lessons)
    : chapters.find(chapter => chapter.id === chapterId)?.lessons ?? [];
}

export function isEnglishSubject(name: string, slug: string) {
  const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  return [name, slug].some(value => ["tieng anh", "anh van", "english"].includes(normalize(value)));
}

// Only intentionally marked text lessons are vocabulary data; ordinary theory
// and attachments remain unchanged. Accept pasted tab-separated Excel rows too.
export function parseVocabulary(content: string): VocabularyWord[] {
  const lines = content.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  if (lines.shift()?.trim().toUpperCase() !== "VOCABULARY") return [];
  const words: VocabularyWord[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    const parts = line.split(line.includes("\t") ? "\t" : "|").map(s => s.trim());
    if (parts.length < 2 || parts.length > 5 || !parts[0] || !parts[1]) continue;
    const [term, meaning, pronunciation = "", example = "", partOfSpeech = ""] = parts;
    if (term.length > 200 || meaning.length > 500 || pronunciation.length > 200 || example.length > 1000 || partOfSpeech.length > 60) continue;
    const key = term.toLocaleLowerCase("en") + "\u0000" + meaning.toLocaleLowerCase("vi");
    if (seen.has(key)) continue;
    seen.add(key);
    words.push({ term, meaning, pronunciation, example, ...(partOfSpeech ? { partOfSpeech } : {}) });
  }
  return words;
}

export function shuffle<T>(values: readonly T[], random = Math.random): T[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeVocabularyAnswer(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en");
}

export function vocabularyKey(word: VocabularyWord) {
  return JSON.stringify([normalizeVocabularyAnswer(word.term), normalizeVocabularyAnswer(word.meaning)]);
}

export function selectVocabularyWords(lessons: VocabularyLesson[], selected: readonly string[], limit: number | "all", randomSeed?: number) {
  const seen = new Set<string>();
  const words = lessons.filter(lesson => selected.includes(lesson.id)).flatMap(lesson => lesson.words).filter(word => {
    const key = vocabularyKey(word);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  let state = randomSeed ?? 0;
  const ordered = randomSeed === undefined ? words : shuffle(words, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  });
  return limit === "all" ? ordered : ordered.slice(0, Math.max(0, limit));
}
