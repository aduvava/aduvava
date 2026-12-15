"use client";

import { useEffect, useRef, useState } from "react";
import { Flag, MessageCircleMore, Send, Trash2 } from "lucide-react";
import { communityReportOptions, type CommunityReportType } from "@/lib/compliance-requests";

type Message = { id: string; name: string; text: string; time: string; mine: boolean; canDelete: boolean };

export function GroupChat({ groupId }: { groupId: string }) {
  const endpoint = "/api/study-groups/" + encodeURIComponent(groupId) + "/chat";
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [reportId, setReportId] = useState<string | null>(null);
  const [reason, setReason] = useState<CommunityReportType>("BULLYING");
  const listRef = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const writing = useRef(false);
  const revision = useRef(0);

  useEffect(() => {
    let active = true;
    let near = false;
    let controller: AbortController | undefined;
    async function refresh() {
      if (!active || !near || writing.current || controller || document.visibilityState !== "visible") return;
      const version = revision.current;
      controller = new AbortController();
      try {
        const res = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        if (!res.ok) {
          if (active && (res.status === 401 || res.status === 404 || res.status === 403)) {
            setMessages([]); setError("Bạn không còn quyền xem chat nhóm.");
          }
          return;
        }
        const body = await res.json() as { messages: Message[] };
        if (active && revision.current === version && !writing.current) {
          setMessages(body.messages);
          setError("");
        }
      } catch {
        if (active) setError("Không tải được chat. Hệ thống sẽ thử lại.");
      } finally {
        controller = undefined;
        if (active) setLoading(false);
      }
    }
    const observer = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([entry]) => {
      near = entry.isIntersecting;
      if (near) void refresh();
    }, { rootMargin: "180px 0px" }) : null;
    if (observer && listRef.current) observer.observe(listRef.current);
    else { near = true; void refresh(); }
    const timer = setInterval(() => void refresh(), 5000);
    const onVisible = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(timer);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [endpoint]);

  useEffect(() => {
    const list = listRef.current;
    if (list && follow.current) list.scrollTop = list.scrollHeight;
  }, [messages, loading]);

  async function mutate(method: "POST" | "DELETE", body: Record<string, string>, reporting = false) {
    if (writing.current) return;
    writing.current = true;
    revision.current += 1;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const res = await fetch(endpoint + (reporting ? "/report" : ""), {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể thực hiện.");
      if (reporting) { setReportId(null); setNotice(data.message || "Đã gửi báo cáo."); }
      else {
        if (method === "POST") { follow.current = true; setDraft(""); }
        setMessages(data.messages);
        setLoading(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể kết nối.");
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="mt-7 min-w-0 rounded-3xl border border-orange-100 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black"><MessageCircleMore className="h-5 w-5 text-orange-500" /> Chat nhóm</h2>
          <p className="mt-1 text-xs text-slate-500">Chỉ thành viên trong nhóm được xem và nhắn tin. Tin nhắn bị báo cáo có thể được quản trị viên kiểm tra.</p>
        </div>
      </div>
      <div ref={listRef} onScroll={(event) => {
        const list = event.currentTarget;
        follow.current = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
      }} className="mt-4 h-[320px] space-y-3 overflow-y-auto rounded-2xl bg-slate-50 p-3 sm:h-[380px]" aria-label="Tin nhắn nhóm">
        {loading && <p className="text-center text-sm text-slate-500">Đang tải tin nhắn...</p>}
        {!loading && !messages.length && <p className="py-8 text-center text-sm text-slate-500">Chưa có tin nhắn. Hãy bắt đầu trò chuyện!</p>}
        {messages.map((message) => (
          <div key={message.id} className={"flex min-w-0 " + (message.mine ? "justify-end" : "justify-start")}>
            <div className={"max-w-[90%] min-w-0 rounded-2xl px-3 py-2 sm:max-w-[80%] " + (message.mine ? "bg-orange-100 text-orange-950" : "border border-slate-100 bg-white text-slate-800")}>
              <p className="break-words text-xs font-black">{message.mine ? "Bạn" : message.name}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>
              <div className="mt-1 flex flex-wrap items-center justify-end gap-3 text-[10px] text-slate-600">
                <time dateTime={message.time}>{new Date(message.time).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</time>
                {!message.mine && <button type="button" disabled={busy} onClick={() => { setReportId(message.id); setReason("BULLYING"); }} className="inline-flex items-center gap-1 font-semibold"><Flag className="h-3 w-3" /> Báo cáo</button>}
                {message.canDelete && <button type="button" disabled={busy} onClick={() => { if (window.confirm("Xóa tin nhắn này?")) void mutate("DELETE", { id: message.id }); }} className="inline-flex items-center gap-1 font-semibold text-red-700"><Trash2 className="h-3 w-3" /> Xóa</button>}
              </div>
            </div>
          </div>
        ))}
      </div>
      {reportId && <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3">
        <p className="text-sm font-bold text-red-800">Báo cáo tin nhắn</p>
        <select aria-label="Lý do báo cáo" value={reason} onChange={(event) => setReason(event.target.value as CommunityReportType)} className="mt-2 w-full rounded-lg border bg-white p-2 text-sm">
          {communityReportOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void mutate("POST", { messageId: reportId, reason }, true)} className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white">Gửi báo cáo</button>
          <button type="button" onClick={() => setReportId(null)} className="rounded-lg px-3 py-2 text-xs font-bold text-slate-700">Hủy</button>
        </div>
      </div>}
      <form onSubmit={(event) => { event.preventDefault(); if (draft.trim()) void mutate("POST", { message: draft.trim() }); }} className="mt-3 flex items-center gap-2">
        <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={500} aria-label="Nhập tin nhắn nhóm" placeholder="Nhắn tin cho nhóm..." className="min-w-0 flex-1 rounded-full border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-orange-400" />
        <button type="submit" disabled={busy || !draft.trim()} aria-label="Gửi tin nhắn" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-orange-500 text-white disabled:opacity-40"><Send className="h-5 w-5" /></button>
      </form>
      {error && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-2 text-xs font-semibold text-emerald-700">{notice}</p>}
      <p className="mt-2 text-xs leading-5 text-slate-500">Hiển thị 60 tin nhắn mới nhất. Không chia sẻ số điện thoại, địa chỉ, mật khẩu hoặc thông tin riêng tư.</p>
    </section>
  );
}
