export type VocabularyWord = { term: string; meaning: string; pronunciation: string; example: string };
export type VocabularyLesson = { id: string; title: string; chapter: string; words: VocabularyWord[] };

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
    if (parts.length < 2 || parts.length > 4 || !parts[0] || !parts[1]) continue;
    const [term, meaning, pronunciation = "", example = ""] = parts;
    if (term.length > 200 || meaning.length > 500 || pronunciation.length > 200 || example.length > 1000) continue;
    const key = term.toLocaleLowerCase("en") + "\u0000" + meaning.toLocaleLowerCase("vi");
    if (seen.has(key)) continue;
    seen.add(key);
    words.push({ term, meaning, pronunciation, example });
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
