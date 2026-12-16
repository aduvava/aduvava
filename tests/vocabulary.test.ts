import test from "node:test";
import assert from "node:assert/strict";
import { isEnglishSubject, parseVocabulary, shuffle, normalizeVocabularyAnswer, selectVocabularyWords, vocabularyKey, groupVocabularyChapters, vocabularyChapterLessons } from "../src/lib/vocabulary";

test("vocabulary tab is only for English aliases", () => {
  assert.equal(isEnglishSubject("Tiếng Anh", "tieng-anh"), true);
  assert.equal(isEnglishSubject("Anh văn", "english"), true);
  assert.equal(isEnglishSubject("Ngữ văn", "ngu-van"), false);
  assert.equal(isEnglishSubject("Toán", "math"), false);
});

test("only marked vocabulary lessons are parsed, with optional pronunciation and example", () => {
  assert.deepEqual(parseVocabulary("Ordinary theory\nhello | xin chào"), []);
  const words = parseVocabulary("VOCABULARY\nhello | xin chào | /həˈləʊ/ | Hello!\nworld\tthế giới\nHELLO | Xin chào\nbad row");
  assert.equal(words.length, 2);
  assert.deepEqual(words[0], { term: "hello", meaning: "xin chào", pronunciation: "/həˈləʊ/", example: "Hello!" });
  assert.equal(words[1].meaning, "thế giới");
});

test("shuffling preserves all values without mutating original and answer normalization handles case and whitespace", () => {
  const words = ["a", "b", "c"];
  assert.deepEqual(shuffle(words, () => 0), ["b", "c", "a"]);
  assert.deepEqual(words, ["a", "b", "c"]);
  assert.equal(normalizeVocabularyAnswer("  GOOD   Morning "), "good morning");
});

test("optional fifth column adds part of speech without breaking old lessons", () => {
  assert.deepEqual(parseVocabulary("VOCABULARY\nfifty | năm mươi | /ˈfɪfti/ | fifty people | number\nhello | xin chào"), [
    { term: "fifty", meaning: "năm mươi", pronunciation: "/ˈfɪfti/", example: "fifty people", partOfSpeech: "number" },
    { term: "hello", meaning: "xin chào", pronunciation: "", example: "" },
  ]);
});

test("selected units, count and ordering are consistent and exclude unselected lessons", () => {
  const a = parseVocabulary("VOCABULARY\napple | táo\nbook | sách\ncat | mèo");
  const b = parseVocabulary("VOCABULARY\nbook | sách\ndog | chó\nfish | cá");
  const c = parseVocabulary("VOCABULARY\nhat | mũ");
  const lessons = [{ id: "a", title: "A", chapterId: "1", chapter: "1", words: a }, { id: "b", title: "B", chapterId: "2", chapter: "2", words: b }, { id: "c", title: "C", chapterId: "3", chapter: "3", words: c }];
  assert.deepEqual(selectVocabularyWords(lessons, ["b", "a"], "all").map(word => word.term), ["apple", "book", "cat", "dog", "fish"]);
  assert.deepEqual(selectVocabularyWords(lessons, ["a"], 2).map(word => word.term), ["apple", "book"]);
  assert.deepEqual(selectVocabularyWords(lessons, [], "all"), []);
  const random = selectVocabularyWords(lessons, ["a", "b"], 3, 123);
  assert.equal(random.length, 3);
  assert.deepEqual(random, selectVocabularyWords(lessons, ["a", "b"], 3, 123));
  assert.equal(new Set(random.map(vocabularyKey)).size, 3);
  assert.ok(random.every(word => word.term !== "hat"));
  assert.equal(vocabularyKey(a[1]), vocabularyKey(b[0]));
});

test("vocabulary chapters group real lesson relationships in Admin order", () => {
  const words = parseVocabulary("VOCABULARY\nhello | xin chào");
  const lessons = [
    { id: "a", title: "Unit 1: Từ vựng trọng tâm", chapterId: "unit-1", chapter: "UNIT 1", words },
    { id: "b", title: "Unit 1: Word Form", chapterId: "unit-1", chapter: "UNIT 1", words },
    { id: "c", title: "Unit 2: Từ vựng trọng tâm", chapterId: "unit-2", chapter: "UNIT 2", words },
    { id: "d", title: "Same chapter label", chapterId: "other", chapter: "UNIT 1", words },
  ];
  const chapters = groupVocabularyChapters(lessons);
  assert.deepEqual(chapters.map(chapter => [chapter.id, chapter.title]), [["unit-1", "UNIT 1"], ["unit-2", "UNIT 2"], ["other", "UNIT 1"]]);
  assert.deepEqual(vocabularyChapterLessons(chapters, "unit-1").map(lesson => lesson.id), ["a", "b"]);
  assert.equal(vocabularyChapterLessons(chapters, "unit-1")[0].title, lessons[0].title);
  assert.deepEqual(vocabularyChapterLessons(chapters, "unit-2").map(lesson => lesson.id), ["c"]);
  assert.deepEqual(vocabularyChapterLessons(chapters, null).map(lesson => lesson.id), ["a", "b", "c", "d"]);
  assert.deepEqual(vocabularyChapterLessons(chapters, "missing"), []);
  assert.deepEqual(groupVocabularyChapters([]), []);
  assert.deepEqual(selectVocabularyWords(vocabularyChapterLessons(chapters, "unit-2"), ["a", "b"], "all"), []);
});
