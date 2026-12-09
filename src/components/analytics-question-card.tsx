import { Check, ChevronDown, UsersRound } from "lucide-react";
import type { buildPracticeAnalytics } from "@/lib/group-practice-analytics";
import { RichContent } from "@/components/rich-content";

type Row = ReturnType<typeof buildPracticeAnalytics>["rows"][number];
type Question = { id: string; prompt: string; answerOptions: { id: string; label: string; content: string; isCorrect: boolean }[] };
const pct = (n: number | null) => n === null ? "—" : (n * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + "%";

export function AnalyticsQuestionCard({ row, question, total, names, initiallyOpen = false }: {
  row: Row; question: Question; total: number; names: (id: string) => string; initiallyOpen?: boolean;
}) {
  const high = row.wrongRate !== null && row.wrongRate >= 0.5;
  const tone = high ? "border-red-200" : "border-slate-200";
  const rateTone = row.wrongRate === null ? "bg-slate-100 text-slate-600" : high ? "bg-red-100 text-red-800" : row.wrong ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800";
  const parts = [
    { label: "Đúng", count: row.correct, color: "bg-emerald-500" },
    { label: "Sai", count: row.wrong, color: "bg-red-500" },
    { label: "Bỏ trống", count: row.skipped, color: "bg-slate-400" },
    { label: "Chưa đánh giá", count: row.pending, color: "bg-amber-400" },
  ];
  return <details open={initiallyOpen || undefined} className={`group rounded-lg border bg-white ${tone}`}>
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500 sm:flex-nowrap [&::-webkit-details-marker]:hidden">
      <span className="shrink-0 font-bold text-slate-900">Câu {row.position}</span>
      <span className={`shrink-0 rounded px-1.5 py-0.5 font-bold tabular-nums ${rateTone}`}>Tỷ lệ sai {pct(row.wrongRate)}</span>
      <span className="shrink-0 font-medium tabular-nums text-slate-600">{row.wrong}/{row.graded} sai · {row.answered}/{total} trả lời</span>
      <div className="order-last flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 sm:order-none sm:ml-auto sm:w-24 lg:w-32" aria-label={parts.map(p => p.label + ": " + p.count).join(", ")}>
        {parts.map(p => <span key={p.label} className={p.color} style={{ width: (total ? p.count / total * 100 : 0) + "%" }} />)}
      </div>
      <ChevronDown aria-hidden="true" className="ml-auto h-4 w-4 shrink-0 text-slate-500 transition group-open:rotate-180 sm:ml-0"/>
    </summary>
    <div className="space-y-2 border-t border-slate-100 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold tabular-nums">
        <span className="text-emerald-800">Đúng: {row.correct} ({pct(row.graded ? row.correct / row.graded : null)})</span>
        <span className="text-red-800">Sai: {row.wrong}</span>
        <span className="text-slate-600">Bỏ trống: {row.skipped}</span>
        <span className="text-amber-800">Chưa đánh giá: {row.pending}</span>
      </div>
      <div><p className="mb-0.5 text-xs font-semibold text-slate-500">Nội dung câu hỏi</p><RichContent value={question.prompt} className="break-words text-sm font-medium leading-5 text-slate-900" imageClassName="max-h-40"/></div>
      {row.options.length > 0 && <section>
        <h3 className="mb-1 text-xs font-bold text-slate-800">Phân bố lựa chọn <span className="font-normal text-slate-500">(trên số người trả lời)</span></h3>
        <div className="grid gap-1 sm:grid-cols-2">{row.options.map(o => {
          const option = question.answerOptions.find(x => x.id === o.id);
          const correct = option?.isCorrect === true;
          const ratio = row.answered ? o.count / row.answered : null;
          return <div key={o.id} className={`min-w-0 rounded border px-2 py-1.5 ${correct ? "border-emerald-200 bg-emerald-50" : o.count ? "border-red-200 bg-red-50" : "border-slate-100 bg-slate-50"}`}>
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
              <span className={`font-black ${correct ? "text-emerald-800" : o.count ? "text-red-800" : "text-slate-700"}`}>{o.label}.</span>
              {correct && <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-800"><Check className="h-3 w-3"/>Đáp án đúng</span>}
              <span className="ml-auto font-bold tabular-nums text-slate-700">{o.count} người · {pct(ratio)}</span>
            </div>
            {option && <RichContent value={option.content} className="break-words text-xs leading-4 text-slate-800" imageClassName="max-h-32"/>}
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200"><div className={`h-full ${correct ? "bg-emerald-500" : "bg-red-500"}`} style={{ width: ((ratio ?? 0) * 100) + "%" }}/></div>
          </div>;
        })}</div>
      </section>}
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 border-t border-slate-100 pt-1.5 text-xs">
        <span className="inline-flex items-center gap-1 font-bold text-slate-800"><UsersRound className="h-3 w-3"/> Người trả lời sai ({row.wrongUsers.length}):</span>
        {row.wrongUsers.length ? <span className="break-words text-red-800">{row.wrongUsers.map(names).join(", ")}</span> : <span className="text-slate-500">Không có</span>}
      </div>
    </div>
  </details>;
}
