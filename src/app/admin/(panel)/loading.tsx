export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="mx-auto w-full max-w-7xl space-y-5 px-4 py-8 sm:px-6">
      <span className="sr-only">Đang tải nội dung...</span>
      <div aria-hidden="true" className="space-y-5 motion-safe:animate-pulse">
        <div className="h-7 w-40 rounded-lg bg-slate-200/70 dark:bg-slate-700/60" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 rounded-2xl border border-slate-200/50 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-800/60"><div className="h-8 w-8 rounded-xl bg-orange-200/60 dark:bg-slate-700" /><div className="mt-3 h-4 w-2/3 rounded bg-slate-200/80 dark:bg-slate-700" /></div>)}
        </div>
        <div className="space-y-4 rounded-2xl border border-slate-200/50 bg-white/60 p-5 dark:border-slate-700 dark:bg-slate-800/60">
          {[70, 85, 60, 75].map((width, index) => <div key={index} className="h-10 rounded-xl bg-slate-100 dark:bg-slate-700/60" style={{ width: width + "%" }} />)}
        </div>
      </div>
    </div>
  );
}
