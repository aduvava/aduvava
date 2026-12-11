"use client";

import { useState } from "react";
import { BookOpen, Check, Layers, ListChecks, Keyboard, Puzzle, RotateCcw } from "lucide-react";
import { type VocabularyLesson, type VocabularyWord, normalizeVocabularyAnswer, shuffle } from "@/lib/vocabulary";

type Mode = "choice" | "typing" | "flashcard" | "matching";
const modes = [
  { id: "choice", label: "Trắc nghiệm chọn đáp án", icon: ListChecks },
  { id: "typing", label: "Trắc nghiệm nhập từ", icon: Keyboard },
  { id: "flashcard", label: "Flashcard", icon: Layers },
  { id: "matching", label: "Ghép cặp", icon: Puzzle },
] as const;
const primary = "rounded-xl bg-orange-500 px-4 py-3 text-sm font-black text-white hover:bg-orange-600 disabled:opacity-40";
const neutral = "rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:border-orange-300 disabled:opacity-40";

function distinctWords(words: VocabularyWord[]) {
  const seen = new Set<string>();
  return words.filter(word => {
    const key = normalizeVocabularyAnswer(word.term) + "\u0000" + normalizeVocabularyAnswer(word.meaning);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function createRounds(words: VocabularyWord[], mode: Mode) {
  const shuffled = shuffle(words);
  if (mode !== "matching") return shuffled.map(word => [word]);
  const rounds: VocabularyWord[][] = [];
  for (const word of shuffled) {
    const round = rounds.find(group => group.length < 5 && !group.some(item =>
      normalizeVocabularyAnswer(item.term) === normalizeVocabularyAnswer(word.term) ||
      normalizeVocabularyAnswer(item.meaning) === normalizeVocabularyAnswer(word.meaning)));
    if (round) round.push(word);
    else rounds.push([word]);
  }
  return rounds;
}

function Practice({ words, distractors, mode, onExit }: { words: VocabularyWord[]; distractors: VocabularyWord[]; mode: Mode; onExit: () => void }) {
  const [rounds] = useState(() => createRounds(words, mode));
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [known, setKnown] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState("");
  const [pickedTerm, setPickedTerm] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [missed, setMissed] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  const [choicesByRound] = useState(() => rounds.map(([word]) => {
    const other = [...new Set(distractors.filter(item => normalizeVocabularyAnswer(item.term) !== normalizeVocabularyAnswer(word.term) &&
      normalizeVocabularyAnswer(item.meaning) !== normalizeVocabularyAnswer(word.meaning)).map(item => item.meaning))];
    return shuffle([word.meaning, ...shuffle(other).slice(0, 3)]);
  }));
  const [meaningOrder] = useState(() => rounds.map(round => shuffle(round.map((_, i) => i))));
  const round = rounds[index];
  const done = !round;
  const processed = rounds.slice(0, index).reduce((sum, group) => sum + group.length, 0);
  const word = round?.[0];
  function next() {
    setIndex(index + 1);
    setSelected(null); setRevealed(false); setTyped(""); setPickedTerm(null);
    setMatched([]); setMissed([]); setMessage("");
  }
  function answer(value: string, expected: string) {
    if (selected !== null) return;
    setSelected(value);
    if (normalizeVocabularyAnswer(value) === normalizeVocabularyAnswer(expected)) setScore(n => n + 1);
  }
  function match(id: number) {
    if (pickedTerm === null || matched.includes(id)) return;
    if (pickedTerm === id) {
      setMatched(items => [...items, id]);
      if (!missed.includes(id)) setScore(n => n + 1);
      setMessage("Ghép đúng!");
    } else {
      setMissed(items => items.includes(pickedTerm) ? items : [...items, pickedTerm]);
      setMessage("Chưa đúng, thử lại nhé.");
    }
    setPickedTerm(null);
  }
  return <section className="mt-5 rounded-3xl border border-orange-100 bg-white p-4 shadow-sm sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="font-black text-slate-900">{modes.find(item => item.id === mode)?.label}</h3>
      <button className={neutral} onClick={onExit}>Quay lại chọn bài</button>
    </div>
    <p className="mt-3 text-sm font-bold text-slate-500">{processed}/{words.length} từ đã học</p>
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-orange-100"><div className="h-full bg-orange-500" style={{ width: (processed / words.length * 100) + "%" }} /></div>
    {done ? <div className="py-12 text-center">
      <Check className="mx-auto h-12 w-12 text-emerald-600" />
      <h4 className="mt-3 text-2xl font-black">Hoàn thành!</h4>
      <p className="mt-2 font-semibold">{mode === "flashcard" ? known + "/" + words.length + " từ đã nhớ" : score + "/" + words.length + " từ đúng ngay lần đầu"}</p>
      <button className={primary + " mt-5 inline-flex items-center gap-2"} onClick={onExit}><RotateCcw className="h-4 w-4" /> Học tiếp</button>
    </div> : mode === "matching" ? <div className="mt-6">
      <p className="mb-3 text-sm font-semibold text-slate-600">Chọn một từ tiếng Anh, sau đó chọn nghĩa tương ứng.</p>
      <div className="grid grid-cols-2 gap-2 sm:gap-4">
        <div className="grid gap-2">{round.map((item, id) => <button key={id} disabled={matched.includes(id)} aria-pressed={pickedTerm === id} onClick={() => setPickedTerm(id)} className={neutral + " break-words " + (matched.includes(id) ? "!bg-emerald-50 !text-emerald-700" : pickedTerm === id ? "!border-orange-500 !bg-orange-50" : "")}>{item.term}</button>)}</div>
        <div className="grid gap-2">{meaningOrder[index].map(id => <button key={id} disabled={matched.includes(id) || pickedTerm === null} onClick={() => match(id)} className={neutral + " break-words " + (matched.includes(id) ? "!bg-emerald-50 !text-emerald-700" : "")}>{round[id].meaning}</button>)}</div>
      </div>
      <p aria-live="polite" className="mt-3 min-h-6 text-sm font-bold text-slate-600">{message}</p>
      <button className={primary + " mt-3 w-full"} disabled={matched.length !== round.length} onClick={next}>Tiếp tục</button>
    </div> : mode === "flashcard" ? <div className="mt-6">
      <button type="button" className="flex min-h-48 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-orange-200 bg-orange-50 p-6 text-center" onClick={() => setRevealed(v => !v)} aria-label="Lật thẻ từ vựng">
        <span className="break-words text-2xl font-black text-slate-900 sm:text-3xl">{revealed ? word.meaning : word.term}</span>
        {revealed && word.pronunciation ? <span className="text-sm font-semibold text-slate-600">{word.pronunciation}</span> : null}
        {revealed && word.example ? <span className="text-sm text-slate-600">{word.example}</span> : null}
        <span className="text-xs font-bold text-orange-700">Chạm để lật thẻ</span>
      </button>
      <div className="mt-4 grid grid-cols-2 gap-3"><button className={neutral} disabled={!revealed} onClick={next}>Chưa nhớ</button><button className={primary} disabled={!revealed} onClick={() => { setKnown(n => n + 1); next(); }}>Đã nhớ</button></div>
    </div> : <div className="mt-6">
      <p className="text-sm font-bold text-slate-500">{mode === "choice" ? "Chọn nghĩa tiếng Việt" : "Nhập từ tiếng Anh"}</p>
      <h4 className="mt-2 break-words text-2xl font-black">{mode === "choice" ? word.term : word.meaning}</h4>
      {mode === "choice" ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{choicesByRound[index].map(choice =>
        <button key={choice} disabled={selected !== null} className={neutral + " break-words text-left " + (selected !== null && choice === word.meaning ? "!border-emerald-500 !bg-emerald-50 !text-emerald-800 !opacity-100" : selected === choice ? "!border-red-400 !bg-red-50 !text-red-800 !opacity-100" : "")} onClick={() => answer(choice, word.meaning)}>{choice}</button>
      )}</div> : <form className="mt-4 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (typed.trim()) answer(typed, word.term); }}>
        <input aria-label="Từ tiếng Anh" autoComplete="off" spellCheck={false} className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3" value={typed} disabled={selected !== null} onChange={e => setTyped(e.target.value)} placeholder="Nhập đáp án..." />
        <button type="submit" className={primary} disabled={!typed.trim() || selected !== null}>Kiểm tra</button>
      </form>}
      {selected !== null ? <div className="mt-4 rounded-xl bg-slate-50 p-4" aria-live="polite">
        <p className="font-black">{normalizeVocabularyAnswer(selected) === normalizeVocabularyAnswer(mode === "choice" ? word.meaning : word.term) ? "Chính xác!" : "Chưa chính xác"}</p>
        <p className="mt-1 break-words font-semibold text-emerald-700">{word.term} — {word.meaning}</p>
        {word.pronunciation ? <p className="mt-1 text-sm">{word.pronunciation}</p> : null}
        {word.example ? <p className="mt-1 text-sm">{word.example}</p> : null}
        <button className={primary + " mt-4 w-full"} onClick={next}>Câu tiếp theo</button>
      </div> : null}
    </div>}
  </section>;
}

export function VocabularyLearning({ lessons }: { lessons: VocabularyLesson[] }) {
  const [scope, setScope] = useState("all");
  const [mode, setMode] = useState<Mode | null>(null);
  const allWords = distinctWords(lessons.flatMap(lesson => lesson.words));
  const words = scope === "all" ? allWords : lessons.find(lesson => lesson.id === scope)?.words ?? [];
  return <section>
    <h2 className="flex items-center gap-2 text-xl font-black uppercase text-orange-500"><BookOpen className="h-6 w-6" /> Học từ vựng</h2>
    {!allWords.length ? <p className="mt-5 rounded-2xl border border-dashed border-orange-200 bg-white p-6 text-sm font-semibold text-slate-500">Chưa có dữ liệu từ vựng được xuất bản cho lớp này.</p> : mode ? <Practice words={words} distractors={allWords} mode={mode} onExit={() => setMode(null)} /> : <>
      <div className="mt-5 rounded-2xl border border-orange-100 bg-white p-4 sm:p-5">
        <h3 className="font-black">Chọn bài học</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button aria-pressed={scope === "all"} onClick={() => setScope("all")} className={neutral + " text-left " + (scope === "all" ? "!border-orange-500 !bg-orange-50 !text-orange-700" : "")}>Hỗn hợp — Tất cả bài ({allWords.length} từ)</button>
          {lessons.map(lesson => <button key={lesson.id} aria-pressed={scope === lesson.id} onClick={() => setScope(lesson.id)} className={neutral + " break-words text-left " + (scope === lesson.id ? "!border-orange-500 !bg-orange-50 !text-orange-700" : "")}>{lesson.chapter} · {lesson.title} ({lesson.words.length} từ)</button>)}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {modes.map(item => <button key={item.id} className="flex min-w-0 flex-col items-center gap-3 rounded-2xl border border-orange-100 bg-white p-4 text-center text-sm font-black shadow-sm hover:border-orange-400 hover:bg-orange-50 disabled:opacity-40" disabled={!words.length || (item.id === "choice" && new Set(allWords.map(word => word.meaning)).size < 2)} onClick={() => setMode(item.id)}><item.icon className="h-7 w-7 text-orange-500" />{item.label}</button>)}
      </div>
    </>}
  </section>;
}
