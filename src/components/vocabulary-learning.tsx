"use client";

import { useId, useState } from "react";
import { ArrowRight, BookOpen, Check, Layers, RotateCcw } from "lucide-react";
import { type VocabularyLesson, type VocabularyWord, normalizeVocabularyAnswer, shuffle } from "@/lib/vocabulary";

type Mode = "choice" | "typing" | "flashcard" | "matching";
const modes = [
  { id: "choice", label: "Trắc nghiệm chọn đáp án", description: "Chọn đáp án đúng cho mỗi từ vựng." },
  { id: "typing", label: "Trắc nghiệm nhập từ", description: "Gõ chính xác từ vựng tương ứng." },
  { id: "flashcard", label: "Flashcard", description: "Ôn tập từ vựng bằng thẻ ghi nhớ." },
  { id: "matching", label: "Ghép cặp", description: "Nối từ vựng với nghĩa phù hợp." },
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

// Decorative vector artwork is self-contained: no external image requests.
function ModeArtwork({ mode }: { mode: Mode }) {
  const id = useId();
  const fill = (name: string) => "url(#" + id + "-" + name + ")";
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 184 120" className="h-[88px] w-full max-w-[154px] sm:h-[112px] sm:max-w-[184px]">
    <defs>
      <linearGradient id={id + "-paper"} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#ffffff"/><stop offset="1" stopColor="#ffedd5"/>
      </linearGradient>
      <linearGradient id={id + "-orange"} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#ffb55a"/><stop offset="1" stopColor="#f97316"/>
      </linearGradient>
      <linearGradient id={id + "-yellow"} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#ffe197"/><stop offset="1" stopColor="#ffb52f"/>
      </linearGradient>
      <linearGradient id={id + "-halo"} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#fff7ed"/><stop offset="1" stopColor="#ffdfb6"/>
      </linearGradient>
      <filter id={id + "-shadow"} x="-35%" y="-35%" width="170%" height="190%">
        <feDropShadow dx="1" dy="5" stdDeviation="3" floodColor="#c76a1b" floodOpacity=".22"/>
      </filter>
    </defs>
    <ellipse cx="88" cy="69" rx="73" ry="39" fill={fill("halo")}/>
    <g stroke="#f59a24" strokeWidth="4.5" strokeLinecap="round" fill="none">
      <path d="M144 27l4-10M153 34l9-6M156 43l10-1"/>
    </g>
    {mode === "choice" ? <g transform="rotate(8 91 62)" filter={fill("shadow")}>
      <rect x="51" y="19" width="81" height="89" rx="12" fill="#f7ba82"/>
      <rect x="48" y="15" width="81" height="89" rx="12" fill={fill("paper")} stroke="#fff" strokeWidth="2"/>
      <circle cx="64" cy="36" r="8" fill="#f97316"/>
      <path d="m60 36 3 3 5-6" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="64" cy="58" r="7" fill="none" stroke="#f7b77e" strokeWidth="3"/>
      <circle cx="64" cy="80" r="7" fill="none" stroke="#f7b77e" strokeWidth="3"/>
      <path d="M79 36h34M79 58h29M79 80h32" stroke="#fac08b" strokeWidth="6" strokeLinecap="round"/>
    </g> : mode === "typing" ? <g filter={fill("shadow")}>
      <rect x="37" y="28" width="104" height="33" rx="9" fill="#f8b478"/>
      <rect x="35" y="24" width="104" height="32" rx="9" fill="#fffdf9" stroke="#fb923c" strokeWidth="2.8"/>
      <path d="M46 32v15" stroke="#f97316" strokeWidth="3" strokeLinecap="round"/>
      <rect x="33" y="64" width="112" height="39" rx="10" fill="#f8b478"/>
      <rect x="31" y="61" width="112" height="38" rx="10" fill={fill("paper")} stroke="#fff" strokeWidth="1.5"/>
      {[0,1].map(row => <g key={row}>{[0,1,2,3,4,5,6].map(col => <rect key={col} x={39+col*14} y={67+row*10} width="10" height="7" rx="2" fill="#ffd3a8" stroke="#f5ba87" strokeWidth=".6"/>)}</g>)}
      <rect x="59" y="87" width="56" height="6" rx="3" fill="#ffd3a8" stroke="#f5ba87" strokeWidth=".6"/>
    </g> : mode === "flashcard" ? <g filter={fill("shadow")}>
      <g transform="rotate(15 102 62)"><rect x="63" y="22" width="77" height="79" rx="11" fill={fill("yellow")}/></g>
      <g transform="rotate(-8 85 62)">
        <rect x="39" y="26" width="91" height="70" rx="11" fill="#f4c495"/>
        <rect x="37" y="23" width="91" height="70" rx="11" fill={fill("paper")} stroke="#fff" strokeWidth="2"/>
        <text x="82.5" y="69" textAnchor="middle" fontSize="34" fontWeight="900" fill="#ea580c">Aa</text>
      </g>
    </g> : <g filter={fill("shadow")}>
      <path transform="rotate(-10 60 65)" d="M31 42h17a10 10 0 1 1 19 0h18q7 0 7 7v13a10 10 0 1 0 0 19v14q0 7-7 7H31q-7 0-7-7V49q0-7 7-7Z" fill={fill("orange")} stroke="#f9a34f" strokeWidth="1.2"/>
      <path transform="rotate(11 120 66)" d="M98 43h14a10 10 0 1 1 19 0h17q7 0 7 7v46q0 7-7 7H98q-7 0-7-7V80a9.5 9.5 0 1 1 0-19V50q0-7 7-7Z" fill={fill("yellow")} stroke="#ffc45e" strokeWidth="1.2"/>
    </g>}
  </svg>;
}

export function VocabularyLearning({ lessons }: { lessons: VocabularyLesson[] }) {
  const [scope, setScope] = useState("all");
  const [mode, setMode] = useState<Mode | null>(null);
  const allWords = distinctWords(lessons.flatMap(lesson => lesson.words));
  const words = scope === "all" ? allWords : lessons.find(lesson => lesson.id === scope)?.words ?? [];
  return <section>
    <h2 className="flex items-center gap-2 text-xl font-black uppercase text-orange-500"><BookOpen className="h-6 w-6" /> Học từ vựng</h2>
    {!allWords.length ? <p className="mt-5 rounded-2xl border border-dashed border-orange-200 bg-white p-6 text-sm font-semibold text-slate-500">Chưa có dữ liệu từ vựng được xuất bản cho lớp này.</p> : mode ? <Practice words={words} distractors={allWords} mode={mode} onExit={() => setMode(null)} /> : <>
      <div className="mt-5 rounded-2xl border border-orange-100/80 bg-white p-3.5 shadow-[0_3px_16px_rgba(194,104,28,0.05)] sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-500"><Layers aria-hidden="true" className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h3 className="text-base font-black text-slate-900 sm:text-lg">Chọn bài học</h3>
            <p className="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">Chọn một bài học để bắt đầu học từ vựng.</p>
          </div>
        </div>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {[{ id: "all", title: "Hỗn hợp — Tất cả bài", count: allWords.length }, ...lessons.map(lesson => ({ id: lesson.id, title: lesson.chapter === lesson.title ? lesson.title : lesson.chapter + " · " + lesson.title, count: lesson.words.length }))].map(lesson => {
            const active = scope === lesson.id;
            return <button type="button" key={lesson.id} aria-pressed={active} onClick={() => setScope(lesson.id)}
              className={"flex min-h-12 min-w-0 items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left text-sm font-extrabold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 sm:px-4 " + (active ? "border-orange-400 bg-gradient-to-r from-orange-50 to-[#fff3df] text-orange-700 shadow-[0_3px_10px_rgba(249,115,22,0.13)]" : "border-slate-200/90 bg-white text-slate-700 shadow-sm hover:border-orange-200 hover:bg-orange-50/40")}>
              <span className="min-w-0 break-words">{lesson.title} ({lesson.count} từ)</span>
              {active ? <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-orange-500 text-white"><Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} /></span> : null}
            </button>;
          })}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {modes.map(item => <button type="button" key={item.id}
          className="group relative isolate flex min-w-0 flex-col overflow-hidden rounded-2xl border border-orange-100/80 bg-white px-3 pb-3 pt-2 text-left shadow-[0_4px_15px_rgba(180,103,35,0.07)] transition hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-[0_8px_22px_rgba(180,103,35,0.13)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 sm:px-5 sm:pb-4 sm:pt-3"
          disabled={!words.length || (item.id === "choice" && new Set(allWords.map(word => word.meaning)).size < 2)} onClick={() => setMode(item.id)}>
          <svg aria-hidden="true" viewBox="0 0 300 65" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-12 w-full text-orange-50 sm:h-16"><path d="M0 15C75-12 120 61 192 56c47-3 74-24 108-29v38H0Z" fill="currentColor"/></svg>
          <div className="flex w-full justify-center"><ModeArtwork mode={item.id} /></div>
          <span className="mt-1 block break-words text-sm font-black leading-snug text-slate-900 sm:text-base">{item.label}</span>
          <span className="mt-1 block text-xs font-medium leading-relaxed text-slate-500 sm:text-sm">{item.description}</span>
          <span aria-hidden="true" className="mt-auto flex w-full justify-end pt-3">
            <span className="grid h-8 w-9 place-items-center rounded-full bg-orange-50 text-orange-600 transition group-hover:bg-orange-500 group-hover:text-white sm:h-9 sm:w-11"><ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} /></span>
          </span>
        </button>)}
      </div>
    </>}
  </section>;
}
