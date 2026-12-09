import { AlertTriangle, Check, ChevronDown, CircleHelp, Minus, UsersRound, X } from "lucide-react";
import type { buildPracticeAnalytics } from "@/lib/group-practice-analytics";
import { RichContent } from "@/components/rich-content";

type Row = ReturnType<typeof buildPracticeAnalytics>["rows"][number];
type Question = { id: string; prompt: string; answerOptions: { id: string; label: string; content: string; isCorrect: boolean }[] };
const pct = (n: number | null) => n === null ? "—" : (n * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 }) + "%";

export function AnalyticsQuestionCard({ row, question, total, names, initiallyOpen = false }: {
  row: Row; question: Question; total: number; names: (id: string) => string; initiallyOpen?: boolean;
}) {
  const high = row.wrongRate !== null && row.wrongRate >= 0.5;
  const tone = row.wrongRate === null ? "border-slate-200" : high ? "border-red-300" : row.wrong ? "border-amber-200" : "border-emerald-200";
  const rateTone = row.wrongRate === null ? "bg-slate-100 text-slate-600" : high ? "bg-red-100 text-red-800" : row.wrong ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800";
  const parts = [
    { label: "Đúng", count: row.correct, color: "bg-emerald-500" },
    { label: "Sai", count: row.wrong, color: "bg-red-500" },
    { label: "Bỏ trống", count: row.skipped, color: "bg-slate-400" },
    { label: "Chưa đánh giá", count: row.pending, color: "bg-amber-400" },
  ];
  const tiles = [
    { label: "Trả lời đúng", count: row.correct, detail: pct(row.graded ? row.correct / row.graded : null), Icon: Check, cls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
    { label: "Trả lời sai", count: row.wrong, detail: pct(row.wrongRate), Icon: X, cls: "border-red-200 bg-red-50 text-red-800" },
    { label: "Bỏ trống", count: row.skipped, detail: pct(total ? row.skipped / total : null), Icon: Minus, cls: "border-slate-200 bg-slate-50 text-slate-700" },
    { label: "Chưa đánh giá", count: row.pending, detail: pct(total ? row.pending / total : null), Icon: CircleHelp, cls: "border-amber-200 bg-amber-50 text-amber-900" },
  ];
  return <details open={initiallyOpen || undefined} className={`group overflow-hidden rounded-2xl border bg-white shadow-sm transition ${tone}`}>
    <summary className="cursor-pointer list-none px-3 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-500 sm:px-4 [&::-webkit-details-marker]:hidden">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-black text-white">Câu {row.position}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-800">{high ? "Cần chú ý" : row.wrong ? "Còn câu trả lời sai" : row.graded ? "Không có câu trả lời sai" : "Chưa có kết quả đánh giá"}</p>
          <p className="text-xs text-slate-600">{row.answered}/{total} người trả lời · {row.wrong}/{row.graded} sai</p>
        </div>
        <div className={`rounded-lg px-2.5 py-1.5 text-right ${rateTone}`}><p className="text-[10px] font-bold uppercase tracking-wider">Tỷ lệ sai</p><p className="text-lg font-black tabular-nums sm:text-xl">{pct(row.wrongRate)}</p></div>
        <ChevronDown aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-500 transition group-open:rotate-180"/>
      </div>
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-100" aria-label={parts.map(p => p.label + ": " + p.count).join(", ")}>
        {parts.map(p => <span key={p.label} className={p.color} style={{ width: (total ? p.count / total * 100 : 0) + "%" }} />)}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-slate-600">
        {parts.map(p => <span key={p.label} className="inline-flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${p.color}`}/>{p.label}: {p.count}</span>)}
      </div>
    </summary>
    <div className="space-y-3.5 border-t border-slate-100 px-3 pb-3.5 pt-3 sm:px-4">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {tiles.map(({ label, count, detail, Icon, cls }) => <div key={label} className={`rounded-lg border p-2.5 ${cls}`}>
          <p className="flex items-center gap-1.5 text-xs font-bold"><Icon className="h-4 w-4 shrink-0"/>{label}</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5"><span className="text-xl font-black tabular-nums">{count}</span><span className="text-xs font-bold">{detail}</span></div>
        </div>)}
      </div>
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3"><p className="mb-1.5 text-xs font-black uppercase tracking-wider text-slate-500">Nội dung câu hỏi</p><RichContent value={question.prompt} className="text-sm font-semibold leading-6 text-slate-900"/></div>
      {row.options.length > 0 && <section>
        <h3 className="text-sm font-black text-slate-900">Phân bố lựa chọn</h3>
        <p className="mt-1 text-xs text-slate-500">Tỷ lệ trên số người trả lời câu này.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">{row.options.map(o => {
          const option = question.answerOptions.find(x => x.id === o.id);
          const correct = option?.isCorrect === true;
          const ratio = row.answered ? o.count / row.answered : null;
          return <div key={o.id} className={`min-w-0 rounded-lg border p-2.5 ${correct ? "border-emerald-300 bg-emerald-50" : o.count ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"}`}>
            <div className="flex items-center gap-2">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-sm font-black ${correct ? "bg-emerald-600 text-white" : o.count ? "bg-red-600 text-white" : "bg-slate-100 text-slate-700"}`}>{o.label}</span>
              {correct ? <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-800"><Check className="h-3.5 w-3.5"/>Đáp án đúng</span> : o.count > 0 ? <span className="text-xs font-bold text-red-800">Chọn sai</span> : <span className="text-xs text-slate-500">Không ai chọn</span>}
              <span className="ml-auto text-base font-black tabular-nums text-slate-900">{pct(ratio)}</span>
            </div>
            {option && <RichContent value={option.content} className="mt-2 break-words text-sm leading-5 text-slate-800"/>}
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${correct ? "bg-emerald-500" : "bg-red-500"}`} style={{ width: ((ratio ?? 0) * 100) + "%" }}/></div>
            <p className="mt-1 text-xs font-bold text-slate-600">{o.count} người chọn</p>
          </div>;
        })}</div>
      </section>}
      <section className={`rounded-lg border p-3 ${row.wrongUsers.length ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-50"}`}>
        <h3 className="flex items-center gap-2 text-sm font-black text-slate-900">{row.wrongUsers.length ? <AlertTriangle className="h-4 w-4 text-red-700"/> : <UsersRound className="h-4 w-4 text-slate-500"/>} Người trả lời sai ({row.wrongUsers.length})</h3>
        {row.wrongUsers.length ? <div className="mt-2 flex flex-wrap gap-1.5">{row.wrongUsers.map(id => <span key={id} className="max-w-full break-words rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-800">{names(id)}</span>)}</div> : <p className="mt-2 text-sm text-slate-600">Không ghi nhận người trả lời sai ở đợt này.</p>}
      </section>
    </div>
  </details>;
}
