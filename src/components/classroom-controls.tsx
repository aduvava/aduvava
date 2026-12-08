"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Copy, Plus } from "lucide-react";

const primary = "rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 hover:bg-orange-600";
const field = "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-orange-500";

async function mutate(payload: Record<string, string>) {
  const response = await fetch("/api/classrooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Không thực hiện được yêu cầu.");
  return result as { id: string };
}
function errorMessage(error: unknown) { return error instanceof Error ? error.message : "Có lỗi xảy ra."; }

export function CreateClassroom() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setBusy(true); setError("");
    try {
      const result = await mutate({ action: "create", name: String(data.get("name") ?? ""), subject: String(data.get("subject") ?? ""), description: String(data.get("description") ?? "") });
      setOpen(false); router.push("/classes/" + result.id); router.refresh();
    } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }
  return <div>
    <button type="button" onClick={() => setOpen(!open)} className={primary + " inline-flex items-center gap-2"}><Plus className="h-4 w-4" /> Tạo lớp học</button>
    {open && <form onSubmit={submit} className="mt-4 grid gap-3 rounded-2xl border border-orange-100 bg-white p-5">
      <label className="grid gap-1 text-sm font-bold">Tên lớp<input name="name" required minLength={2} maxLength={100} placeholder="Ví dụ: Toán 12A1" className={field}/></label>
      <label className="grid gap-1 text-sm font-bold">Môn học<input name="subject" required maxLength={80} placeholder="Toán học" className={field}/></label>
      <label className="grid gap-1 text-sm font-bold">Mô tả (không bắt buộc)<textarea name="description" maxLength={500} rows={3} className={field}/></label>
      {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
      <div className="flex gap-2"><button disabled={busy} className={primary} type="submit">{busy ? "Đang tạo..." : "Tạo lớp"}</button><button type="button" disabled={busy} onClick={() => setOpen(false)} className="rounded-xl border px-4 py-2 text-sm font-bold">Hủy</button></div>
    </form>}
  </div>;
}

export function CopyClassInvite({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  const path = "/classes/join/" + code;
  async function copy() {
    try { await navigator.clipboard.writeText(new URL(path, window.location.origin).href); setMessage("Đã sao chép liên kết mời."); }
    catch { setMessage("Không sao chép được. Bạn có thể mở liên kết rồi sao chép từ thanh địa chỉ."); }
  }
  return <div className="grid gap-2"><div className="flex flex-wrap gap-2"><button type="button" onClick={copy} className={primary + " inline-flex items-center gap-2"}><Copy className="h-4 w-4"/> Sao chép link mời</button><a href={path} className="rounded-xl border border-orange-200 px-4 py-2 text-sm font-bold text-orange-700">Mở link mời</a></div><p role="status" className="text-xs text-slate-600">{message}</p></div>;
}

export function ClassroomAction({ payload, label, confirmText, destination }: { payload: Record<string, string>; label: string; confirmText?: string; destination?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    if (busy || (confirmText && !window.confirm(confirmText))) return;
    setBusy(true); setError("");
    try { const result = await mutate(payload); if (destination) router.push(destination === "class" ? "/classes/" + result.id : destination); router.refresh(); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }
  const destructive = payload.action === "remove" || payload.action === "leave" || payload.action === "unassign";
  return <div className="inline-flex flex-col gap-1"><button type="button" disabled={busy} onClick={run} className={destructive ? "rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50" : primary}>{busy ? "Đang xử lý..." : label}</button>{error && <p role="alert" className="max-w-xs text-xs text-rose-600">{error}</p>}</div>;
}

export function AssignClassExam({ classroomId, exams }: { classroomId: string; exams: { id: string; title: string }[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected || busy) return;
    setBusy(true); setError("");
    try { await mutate({ action: "assign", classroomId, examId: selected }); setSelected(""); router.refresh(); }
    catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
    <select aria-label="Chọn đề giao cho lớp" value={selected} onChange={e => setSelected(e.target.value)} className={field + " sm:max-w-md"} required><option value="">Chọn đề đã xuất bản của bạn</option>{exams.map(exam => <option key={exam.id} value={exam.id}>{exam.title}</option>)}</select>
    <button type="submit" className={primary} disabled={busy || !selected}>{busy ? "Đang giao..." : "Giao bài"}</button>
    {error && <p role="alert" className="w-full text-sm text-rose-600">{error}</p>}
  </form>;
}
