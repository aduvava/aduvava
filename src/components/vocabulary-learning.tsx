"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, BookOpen, Check, RotateCcw, Search, Volume2, Shuffle, ListOrdered, Star, Settings, Rocket } from "lucide-react";
import { type VocabularyLesson, type VocabularyWord, normalizeVocabularyAnswer, shuffle, selectVocabularyWords, groupVocabularyChapters, vocabularyChapterLessons, vocabularyKey } from "@/lib/vocabulary";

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
  if (mode !== "matching") return words.map(word => [word]);
  const rounds: VocabularyWord[][] = [];
  for (const word of words) {
    const last = rounds[rounds.length - 1];
    const round = last && last.length < 5 && !last.some(item =>
      normalizeVocabularyAnswer(item.term) === normalizeVocabularyAnswer(word.term) ||
      normalizeVocabularyAnswer(item.meaning) === normalizeVocabularyAnswer(word.meaning)) ? last : undefined;
    if (round) round.push(word);
    else rounds.push([word]);
  }
  return rounds;
}

function Practice({ words, distractors, mode, onExit, speak, speaking }: { words: VocabularyWord[]; distractors: VocabularyWord[]; mode: Mode; onExit: () => void; speak: (term: string) => void; speaking: string | null }) {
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
      <div className="mt-3 flex justify-center"><SpeakButton term={word.term} speak={speak} speaking={speaking} /></div>
      <div className="mt-4 grid grid-cols-2 gap-3"><button className={neutral} disabled={!revealed} onClick={next}>Chưa nhớ</button><button className={primary} disabled={!revealed} onClick={() => { setKnown(n => n + 1); next(); }}>Đã nhớ</button></div>
    </div> : <div className="mt-6">
      <p className="text-sm font-bold text-slate-500">{mode === "choice" ? "Chọn nghĩa tiếng Việt" : "Nhập từ tiếng Anh"}</p>
      <div className="mt-2 flex items-center gap-2"><h4 className="break-words text-2xl font-black">{mode === "choice" ? word.term : word.meaning}</h4>{mode === "choice" ? <SpeakButton term={word.term} speak={speak} speaking={speaking} /> : null}</div>
      {mode === "choice" ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{choicesByRound[index].map(choice =>
        <button key={choice} disabled={selected !== null} className={neutral + " break-words text-left " + (selected !== null && choice === word.meaning ? "!border-emerald-500 !bg-emerald-50 !text-emerald-800 !opacity-100" : selected === choice ? "!border-red-400 !bg-red-50 !text-red-800 !opacity-100" : "")} onClick={() => answer(choice, word.meaning)}>{choice}</button>
      )}</div> : <form className="mt-4 flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (typed.trim()) answer(typed, word.term); }}>
        <input aria-label="Từ tiếng Anh" autoComplete="off" spellCheck={false} className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3" value={typed} disabled={selected !== null} onChange={e => setTyped(e.target.value)} placeholder="Nhập đáp án..." />
        <button type="submit" className={primary} disabled={!typed.trim() || selected !== null}>Kiểm tra</button>
      </form>}
      {selected !== null ? <div className="mt-4 rounded-xl bg-slate-50 p-4" aria-live="polite">
        <p className="font-black">{normalizeVocabularyAnswer(selected) === normalizeVocabularyAnswer(mode === "choice" ? word.meaning : word.term) ? "Chính xác!" : "Chưa chính xác"}</p>
        <div className="mt-1 flex items-center gap-2"><p className="break-words font-semibold text-emerald-700">{word.term} — {word.meaning}</p>{mode === "typing" ? <SpeakButton term={word.term} speak={speak} speaking={speaking} /> : null}</div>
        {word.pronunciation ? <p className="mt-1 text-sm">{word.pronunciation}</p> : null}
        {word.example ? <p className="mt-1 text-sm">{word.example}</p> : null}
        <button className={primary + " mt-4 w-full"} onClick={next}>Câu tiếp theo</button>
      </div> : null}
    </div>}
  </section>;
}

// Decorative vector artwork is self-contained: no external image requests.
const modeTheme: Record<Mode, { card: string; arrow: string; main: string; light: string; dark: string; halo: string }> = {
  choice: { card: "from-sky-100 via-sky-50 to-white hover:border-sky-200", arrow: "bg-sky-500 group-hover:bg-sky-600", main: "#38a3f0", light: "#a6d8ff", dark: "#1976ce", halo: "#d9efff" },
  typing: { card: "from-violet-100 via-violet-50 to-white hover:border-violet-200", arrow: "bg-violet-500 group-hover:bg-violet-600", main: "#9274ef", light: "#d0c2ff", dark: "#7454d6", halo: "#e9e2ff" },
  flashcard: { card: "from-emerald-100 via-emerald-50 to-white hover:border-emerald-200", arrow: "bg-emerald-500 group-hover:bg-emerald-600", main: "#51c87c", light: "#b4edc5", dark: "#168844", halo: "#d9f8e2" },
  matching: { card: "from-orange-100 via-orange-50 to-white hover:border-orange-200", arrow: "bg-orange-500 group-hover:bg-orange-600", main: "#ff942f", light: "#ffdb75", dark: "#ea6a13", halo: "#ffead1" },
};

function ModeArtwork({ mode }: { mode: Mode }) {
  const id = useId();
  const theme = modeTheme[mode];
  const fill = (name: string) => "url(#" + id + "-" + name + ")";
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 160 108" className="h-20 w-full max-w-[132px] sm:h-[104px] sm:max-w-[164px]">
    <defs>
      <linearGradient id={id + "-main"} x1="0" y1="0" x2="1" y2="1"><stop stopColor={theme.light}/><stop offset=".95" stopColor={theme.main}/></linearGradient>
      <linearGradient id={id + "-paper"} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff"/><stop offset="1" stopColor={theme.halo}/></linearGradient>
      <filter id={id + "-shadow"} x="-35%" y="-35%" width="180%" height="190%"><feDropShadow dx="1" dy="4" stdDeviation="3" floodColor={theme.dark} floodOpacity=".22"/></filter>
    </defs>
    <ellipse cx="80" cy="60" rx="65" ry="35" fill={theme.halo} opacity=".85"/>
    <g stroke={theme.main} strokeWidth="4" strokeLinecap="round" fill="none"><path d="M126 25l5-9M136 33l9-5M138 42l9-1"/></g>
    {mode === "choice" ? <g transform="rotate(7 75 54)" filter={fill("shadow")}>
      <rect x="40" y="16" width="70" height="84" rx="11" fill={theme.dark}/>
      <rect x="37" y="12" width="70" height="84" rx="11" fill={fill("main")}/>
      <rect x="44" y="19" width="56" height="69" rx="7" fill="#fff"/>
      <rect x="56" y="8" width="33" height="14" rx="5" fill={theme.main}/>
      {[0,1,2].map(i => <g key={i}><rect x="51" y={31+i*17} width="10" height="10" rx="3" fill={theme.light}/><path d={`m53 ${36+i*17} 2 2 4-5`} stroke={theme.dark} strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round"/><path d={`M68 ${36+i*17}h22`} stroke={theme.light} strokeWidth="4.5" strokeLinecap="round"/></g>)}
    </g> : mode === "typing" ? <g filter={fill("shadow")}>
      <rect x="20" y="24" width="105" height="54" rx="11" fill={theme.dark}/>
      <rect x="18" y="20" width="105" height="54" rx="11" fill={fill("main")}/>
      <rect x="23" y="25" width="95" height="44" rx="7" fill="#fff"/>
      {[0,1,2].map(row => <g key={row}>{[0,1,2,3,4,5].map(col => <rect key={col} x={28+col*14.5} y={30+row*12} width="11" height="8" rx="2.5" fill={theme.light}/>)}</g>)}
      <path d="M100 61V47c0-6 8-6 8 0v12l4-3c3-2 6 0 6 3 4-2 7 1 7 4 5-1 8 2 7 7l-6 18-15 4-14-15-8-8c-4-5 2-9 6-6l5 5Z" fill="#fff" stroke={theme.dark} strokeWidth="2.5" strokeLinejoin="round"/>
    </g> : mode === "flashcard" ? <g filter={fill("shadow")}>
      <rect x="50" y="23" width="80" height="69" rx="12" transform="rotate(12 90 57)" fill={fill("main")}/>
      <rect x="28" y="17" width="84" height="70" rx="12" transform="rotate(-6 70 52)" fill="#fff" stroke={theme.light} strokeWidth="1.5"/>
      <text x="70" y="64" textAnchor="middle" fontSize="34" fontWeight="900" fill={theme.dark} transform="rotate(-6 70 52)">Aa</text>
    </g> : <g filter={fill("shadow")}>
      <path transform="rotate(-9 55 55)" d="M26 36h16a9 9 0 1 1 18 0h16q6 0 6 6v11a9 9 0 1 0 0 18v15q0 6-6 6H26q-6 0-6-6V42q0-6 6-6Z" fill={theme.main} stroke="#f88320"/>
      <path transform="rotate(10 108 55)" d="M85 38h14a9 9 0 1 1 18 0h16q6 0 6 6v42q0 6-6 6H85q-6 0-6-6V71a9 9 0 1 1 0-18v-9q0-6 6-6Z" fill={theme.light} stroke="#f9c95a"/>
    </g>}
  </svg>;
}

function SpeakButton({ term, speak, speaking }: { term: string; speak: (term: string) => void; speaking: string | null }) {
  return <button type="button" aria-label={"Phát âm " + term} title={"Phát âm " + term}
    onClick={() => speak(term)} className={"grid h-9 w-9 shrink-0 place-items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 " + (speaking === term ? "bg-orange-500 text-white" : "bg-sky-50 text-sky-600 hover:bg-sky-100")}>
    <Volume2 aria-hidden="true" className="h-5 w-5" />
  </button>;
}

export function VocabularyLearning({ lessons, progressKey }: { lessons: VocabularyLesson[]; progressKey?: string }) {
  const chapters = useMemo(() => groupVocabularyChapters(lessons), [lessons]);
  const [chapterId, setChapterId] = useState<string | null>(() => chapters[0]?.id ?? null);
  const chapterLessons = useMemo(() => vocabularyChapterLessons(chapters, chapterId), [chapters, chapterId]);
  const [selectedIds, setSelectedIds] = useState(() => chapterLessons.map(lesson => lesson.id));
  const [mode, setMode] = useState<Mode | null>(null);
  const [limit, setLimit] = useState<number | "all">("all");
  const [order, setOrder] = useState<"ordered" | "random">("ordered");
  const [seed, setSeed] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "known" | "unknown">("all");
  const [remembered, setRemembered] = useState<Set<string>>(() => new Set());
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [audioError, setAudioError] = useState("");
  const requestId = useRef(0);
  const storageKey = progressKey ? "educhi:vocabulary:known:v1:" + progressKey : null;

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(saved)) setRemembered(new Set(saved.filter((value): value is string => typeof value === "string")));
    } catch { /* Browser storage may be disabled. */ }
  }, [storageKey]);

  useEffect(() => () => {
    requestId.current++;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  function toggleKnown(word: VocabularyWord) {
    const key = vocabularyKey(word);
    const next = new Set(remembered);
    if (next.has(key)) next.delete(key); else next.add(key);
    setRemembered(next);
    if (storageKey) {
      try { localStorage.setItem(storageKey, JSON.stringify([...next])); } catch { /* Still works for this session. */ }
    }
  }

  function speak(term: string) {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setAudioError("Trình duyệt này chưa hỗ trợ phát âm. Hãy thử Chrome, Edge hoặc Safari."); return;
    }
    const id = ++requestId.current;
    const synth = window.speechSynthesis;
    synth.cancel();
    setAudioError("");
    const utterance = new SpeechSynthesisUtterance(term);
    utterance.lang = "en-US";
    const voices = synth.getVoices();
    const voice = voices.find(v => v.localService && v.lang === "en-US") ?? voices.find(v => v.lang === "en-US") ?? voices.find(v => v.lang.toLowerCase().startsWith("en"));
    if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
    utterance.rate = 0.85;
    utterance.onend = () => { if (id === requestId.current) setSpeaking(null); };
    utterance.onerror = () => { if (id === requestId.current) { setSpeaking(null); setAudioError("Không phát được âm thanh. Kiểm tra âm lượng và giọng đọc tiếng Anh của trình duyệt."); } };
    setSpeaking(term);
    try { synth.speak(utterance); } catch { setSpeaking(null); setAudioError("Không phát được âm thanh trên thiết bị này."); }
  }

  function stopAudio() {
    requestId.current++;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(null);
  }

  const allWords = useMemo(() => distinctWords(lessons.flatMap(lesson => lesson.words)), [lessons]);
  const available = useMemo(() => selectVocabularyWords(chapterLessons, selectedIds, "all"), [chapterLessons, selectedIds]);
  const words = useMemo(() => selectVocabularyWords(chapterLessons, selectedIds, limit, order === "random" ? seed : undefined), [chapterLessons, selectedIds, limit, order, seed]);
  const allSelected = chapterLessons.length > 0 && chapterLessons.every(lesson => selectedIds.includes(lesson.id));
  const knownCount = words.filter(word => remembered.has(vocabularyKey(word))).length;
  const query = normalizeVocabularyAnswer(search);
  const visible = words.filter(word => (!query || [word.term, word.meaning, word.pronunciation, word.example, word.partOfSpeech ?? ""].some(value => normalizeVocabularyAnswer(value).includes(query))) &&
    (status === "all" || remembered.has(vocabularyKey(word)) === (status === "known")));

  function chooseChapter(id: string | null) {
    if (chapterId === id) return;
    setChapterId(id);
    setSelectedIds(vocabularyChapterLessons(chapters, id).map(lesson => lesson.id));
  }

  function toggleAllLessons() {
    setSelectedIds(allSelected ? [] : chapterLessons.map(lesson => lesson.id));
  }

  function toggleLesson(id: string) {
    setSelectedIds(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]);
  }
  const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100";
  return <section>
    <h2 className="flex items-center gap-2 text-xl font-black uppercase text-orange-500"><BookOpen className="h-6 w-6" /> Học từ vựng</h2>
    {audioError ? <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">{audioError}</p> : null}
    {!allWords.length ? <p className="mt-5 rounded-2xl border border-dashed border-orange-200 bg-white p-6 text-sm font-semibold text-slate-500">Chưa có dữ liệu từ vựng được xuất bản cho lớp này.</p> : mode ? <Practice words={words} distractors={allWords} mode={mode} onExit={() => { stopAudio(); setMode(null); }} speak={speak} speaking={speaking} /> : <>
      <div className="mt-5 rounded-[1.4rem] border border-orange-100/60 bg-white p-3.5 shadow-[0_4px_18px_rgba(116,83,40,0.06)] sm:p-5">
        <div className="grid min-w-0 gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] sm:gap-0">
          <div className="min-w-0 sm:border-r sm:border-slate-200 sm:pr-5">
            <h3 className="flex items-center gap-2 text-sm font-black text-slate-900 sm:text-base"><BookOpen aria-hidden="true" className="h-5 w-5 text-sky-500"/> Chọn bài học</h3>
            <div role="group" aria-label="Chọn Unit hoặc chương" className="mt-3 max-h-64 space-y-2 overflow-y-auto p-0.5">
              {[{ id: null, title: "Hỗn hợp — Tất cả bài", count: chapters.length }, ...chapters.map(chapter => ({ id: chapter.id, title: chapter.title, count: chapter.lessons.length }))].map(chapter => {
                const active = chapter.id === chapterId;
                return <button type="button" key={chapter.id === null ? "all-chapters" : "chapter:" + chapter.id} aria-pressed={active} onClick={() => chooseChapter(chapter.id)}
                  className={"flex min-h-11 w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 " + (active ? "border-sky-300 bg-sky-50 text-sky-800" : "border-slate-200/80 bg-white text-slate-700 hover:border-sky-200 hover:bg-sky-50/50")}>
                  <span aria-hidden="true" className={"grid h-4 w-4 shrink-0 place-items-center rounded-full border " + (active ? "border-sky-500 bg-sky-500 text-white" : "border-slate-300 bg-white")}>{active ? <Check className="h-3 w-3" strokeWidth={3}/> : null}</span>
                  <span className="min-w-0 flex-1 break-words">{chapter.title}</span>
                  <span className="shrink-0 text-xs font-medium text-slate-500">{chapter.count} {chapter.id === null ? "bài" : "mục"}</span>
                </button>;
              })}
            </div>
          </div>
          <div className="min-w-0 sm:pl-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-black text-slate-900 sm:text-base"><Star aria-hidden="true" className="h-5 w-5 fill-amber-100 text-amber-500"/> Mục từ vựng</h3>
              <button type="button" onClick={toggleAllLessons} disabled={!chapterLessons.length} className="rounded-lg px-2 py-1 text-xs font-bold text-orange-700 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50">{allSelected ? "Bỏ chọn tất cả" : "Chọn tất cả"}</button>
            </div>
            <div role="group" aria-label="Chọn mục từ vựng trong bài" className="mt-3 max-h-64 space-y-2 overflow-y-auto p-0.5">
              {chapterLessons.map(lesson => {
                const active = selectedIds.includes(lesson.id);
                return <button type="button" key={lesson.id} aria-pressed={active} onClick={() => toggleLesson(lesson.id)}
                  className={"flex min-h-11 w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 " + (active ? "border-orange-300 bg-orange-50 text-orange-800" : "border-slate-200/80 bg-white text-slate-700 hover:border-orange-200 hover:bg-orange-50/30")}>
                  <span aria-hidden="true" className={"grid h-4 w-4 shrink-0 place-items-center rounded-full border " + (active ? "border-orange-500 bg-orange-500 text-white" : "border-slate-300 bg-white")}>{active ? <Check className="h-3 w-3" strokeWidth={3}/> : null}</span>
                  <span className="min-w-0 break-words">{lesson.title} ({lesson.words.length} từ)</span>
                </button>;
              })}
              {!chapterLessons.length ? <p className="rounded-xl border border-dashed border-slate-200 p-3 text-sm text-slate-500">Bài này chưa có mục từ vựng.</p> : null}
            </div>
          </div>
        </div>
        <div className="relative mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 sm:gap-10">
          <div aria-hidden="true" className="pointer-events-none absolute bottom-0 left-1/2 top-4 hidden w-px bg-slate-200 sm:block"/>
          <label className="grid gap-2">
            <span className="flex items-center gap-2 text-sm font-black text-slate-900 sm:text-base"><Settings aria-hidden="true" className="h-5 w-5 text-violet-500"/> Số từ muốn học</span>
            <select className={field + " !min-h-11"} value={String(limit)} onChange={e => setLimit(e.target.value === "all" ? "all" : Number(e.target.value))}>
              <option value="all">Tất cả ({available.length} từ)</option>
              {[...new Set([5, 10, 15, 20, 30, 50, 100, ...(limit === "all" ? [] : [limit])])].sort((a,b) => a-b).map(n => <option key={n} value={n} disabled={n > available.length && n !== limit}>{n} từ</option>)}
            </select>
            <span className="text-xs font-medium text-slate-500">Đang chọn {words.length}/{available.length} từ</span>
          </label>
          <div>
            <h3 className="flex items-center gap-2 text-sm font-black text-slate-900 sm:text-base"><Rocket aria-hidden="true" className="h-5 w-5 text-emerald-500"/> Thứ tự học</h3>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={order === "ordered"} onClick={() => setOrder("ordered")} className={neutral + " flex min-h-11 items-center justify-center gap-1.5 !px-2 !py-2.5 " + (order === "ordered" ? "!border-orange-400 !bg-orange-50 !text-orange-700" : "")}><ListOrdered className="h-4 w-4 shrink-0"/> Theo thứ tự</button>
              <button type="button" aria-pressed={order === "random"} onClick={() => { setOrder("random"); setSeed(Math.floor(Math.random()*4294967296)); }} className={neutral + " flex min-h-11 items-center justify-center gap-1.5 !px-2 !py-2.5 " + (order === "random" ? "!border-orange-400 !bg-orange-50 !text-orange-700" : "")}><Shuffle className="h-4 w-4 shrink-0"/> Ngẫu nhiên</button>
            </div>
            {order === "random" ? <button type="button" className="mt-2 text-xs font-bold text-orange-700 underline" onClick={() => setSeed(Math.floor(Math.random()*4294967296))}>Xáo trộn lại</button> : null}
          </div>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {modes.map(item => <button type="button" key={item.id}
          className={"group flex min-w-0 flex-col items-center rounded-[1.35rem] border-[5px] border-white bg-gradient-to-b px-2.5 pb-2.5 pt-2 text-center shadow-[0_4px_16px_rgba(80,70,50,0.07)] transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 sm:px-4 sm:pb-3 sm:pt-3 " + modeTheme[item.id].card}
          disabled={!words.length || (item.id === "choice" && new Set(allWords.map(word => word.meaning)).size < 2)} onClick={() => setMode(item.id)}>
          <div className="flex w-full justify-center"><ModeArtwork mode={item.id}/></div>
          <span className="mt-1 block max-w-[15rem] break-words text-sm font-black leading-tight text-slate-900 sm:text-base">{item.label}</span>
          <span className="mt-2 block max-w-[14rem] break-words text-xs font-medium leading-relaxed text-slate-500 sm:text-sm">{item.description}</span>
          <span aria-hidden="true" className="mt-auto flex w-full justify-end pt-2">
            <span className={"grid h-7 w-7 place-items-center rounded-full text-white shadow-sm transition sm:h-8 sm:w-8 " + modeTheme[item.id].arrow}><ArrowRight className="h-4 w-4" strokeWidth={2.5}/></span>
          </span>
        </button>)}
      </div>

      <section className="mt-5 overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-sm">
        <div className="p-3.5 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-black text-slate-900">Danh sách từ vựng ({words.length})</h3><span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">Đã thuộc {knownCount}/{words.length} từ</span></div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label className="relative flex-1"><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input className={field + " !pl-9"} aria-label="Tìm kiếm từ vựng" value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm kiếm từ vựng..." /></label>
            <select aria-label="Lọc theo trạng thái thuộc" className={field + " sm:!w-44"} value={status} onChange={e => setStatus(e.target.value as "all" | "known" | "unknown")}><option value="all">Tất cả</option><option value="known">Đã thuộc</option><option value="unknown">Chưa thuộc</option></select>
          </div>
        </div>
        {visible.length ? <div className="sm:overflow-x-auto"><table className="block w-full table-fixed text-left text-sm sm:table sm:min-w-[680px]">
          <thead className="hidden bg-slate-50 text-xs font-black uppercase tracking-wide text-slate-500 sm:table-header-group"><tr><th scope="col" className="w-[25%] px-4 py-3">Từ vựng</th><th scope="col" className="w-[23%] px-4 py-3">Nghĩa</th><th scope="col" className="w-[15%] px-3 py-3">Loại từ</th><th scope="col" className="px-4 py-3">Ví dụ</th><th scope="col" className="w-20 px-2 py-3 text-center">Thuộc</th></tr></thead>
          <tbody className="block sm:table-row-group">{visible.map(word => {
            const key = vocabularyKey(word);
            const known = remembered.has(key);
            return <tr key={key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 border-t border-slate-100 px-3.5 py-4 even:bg-slate-50/70 sm:table-row sm:p-0">
              <td className="col-start-1 row-start-1 min-w-0 sm:table-cell sm:px-4 sm:py-4 sm:align-middle"><div className="flex items-center gap-2"><SpeakButton term={word.term} speak={speak} speaking={speaking}/><div className="min-w-0"><p className="break-words text-base font-black text-slate-900">{word.term}</p>{word.pronunciation ? <p className="mt-0.5 break-words text-xs font-medium text-slate-500">{word.pronunciation}</p> : null}</div></div></td>
              <td className="col-span-2 break-words font-semibold text-slate-800 sm:table-cell sm:px-4 sm:py-4"><span className="mr-1 text-xs text-slate-500 sm:hidden">Nghĩa:</span>{word.meaning}</td>
              <td className="col-span-2 min-w-0 sm:table-cell sm:px-3 sm:py-4"><span className="mr-1 text-xs text-slate-500 sm:hidden">Loại từ:</span>{word.partOfSpeech ? <span className="inline-block max-w-full break-words rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">{word.partOfSpeech}</span> : <span className="text-xs text-slate-400">—</span>}</td>
              <td className="col-span-2 break-words text-slate-500 sm:table-cell sm:px-4 sm:py-4"><span className="mr-1 text-xs font-bold sm:hidden">Ví dụ:</span>{word.example || "—"}</td>
              <td className="col-start-2 row-start-1 flex flex-col items-center justify-center gap-1 sm:table-cell sm:px-2 sm:py-4 sm:text-center"><button type="button" role="switch" aria-checked={known} aria-label={"Đã thuộc " + word.term} onClick={() => toggleKnown(word)} className={"relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 " + (known ? "bg-orange-500" : "bg-slate-300")}><span className={"absolute left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform " + (known ? "translate-x-5" : "translate-x-0")}/></button><span className="text-[10px] font-semibold text-slate-500 sm:hidden">Thuộc</span></td>
            </tr>;
          })}</tbody>
        </table></div> : <p className="border-t border-slate-100 p-6 text-center text-sm font-semibold text-slate-500">{words.length ? "Không tìm thấy từ phù hợp." : "Chọn ít nhất một bài học để xem từ vựng."}</p>}
      </section>
    </>}
  </section>;
}
