import test from "node:test";
import assert from "node:assert/strict";
import { isEnglishSubject, parseVocabulary, shuffle, normalizeVocabularyAnswer } from "../src/lib/vocabulary";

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
