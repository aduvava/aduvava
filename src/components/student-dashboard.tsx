"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing, Check, ChevronRight, Clock3, Flame, GraduationCap,
  Image as ImageIcon, MessageCircleMore, Play, Send, Sparkles,
  Star, Trophy, X,
} from "lucide-react";
import { clsx } from "clsx";
import { getDashboardImage } from "@/data/dashboard-images";
import { getStoreImageUrl } from "@/lib/store-image-url";
import { MascotAvatar } from "@/components/mascot-avatar";
import { getDashboardSubjects, getSubjectCatalogSize } from "@/lib/dashboard-subjects";
import { getItemVisual } from "@/lib/subject-visuals";
import { specialExamTracks } from "@/lib/special-exam-tracks";
import { communityReportOptions, type CommunityReportType } from "@/lib/compliance-requests";
import { getDefaultDashboardClass } from "@/lib/default-dashboard-class";
import type { AttendanceSummary } from "@/lib/attendance";

type ExamItem = {
  id: string;
  title: string;
  subject: string;
  durationMinutes: number;
  type: string;
};

type DashboardRankingItem = {
  rank: number;
  name: string;
  score: number;
};

type DashboardSubject = {
  slug: string;
  name: string;
};

type DashboardProps = {
  defaultGrade: string | null;
  firstName: string;
  greeting: string;
  dashboardImageKey: string | null;
  dashboardImageName: string | null;
  dashboardUploadedImage?: string | null;
  attendance: AttendanceSummary;
  continueLearning: { title: string; href: string };
  subjects: DashboardSubject[];
  exams: ExamItem[];
  rankingScope: string;
  rankings: DashboardRankingItem[];
};

const studyGroups = [
  {
    id: "secondary",
    label: "Trung học cơ sở",
    classes: ["Lớp 6", "Lớp 7", "Lớp 8", "Lớp 9"],
  },
  {
    id: "high-school",
    label: "Trung học phổ thông",
    classes: ["Lớp 10", "Lớp 11", "Lớp 12"],
  },
  {
    id: "grade-10",
    label: "Ôn thi vào 10",
    classes: ["Môn thi"],
  },
  {
    id: "national-exam",
    label: "Ôn thi THPTQG",
    classes: ["Môn thi", "Kỳ thi riêng"],
  },
];

type CommunityMessage = {
  id: string;
  name: string;
  initials: string;
  text: string;
  time: string;
  color: string;
  replyTo?: Pick<CommunityMessage, "name" | "text">;
};


const rankingColors = [
  "bg-amber-100 text-amber-700",
  "bg-blue-100 text-blue-700",
  "bg-pink-100 text-pink-700",
  "bg-emerald-100 text-emerald-700",
  "bg-violet-100 text-violet-700",
];

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

// Match the EXP shop's homepage-picture previews when a shop item has no uploaded image.
const shopAvatarVisuals = {
  detective: { gradient: "from-amber-100 via-orange-200 to-slate-800", icon: ImageIcon, color: "text-slate-900" },
  ukulele: { gradient: "from-pink-100 via-rose-200 to-orange-400", icon: ImageIcon, color: "text-rose-700" },
  "animated-star": { gradient: "from-slate-950 via-violet-700 to-yellow-300", icon: Sparkles, color: "text-white" },
} as const;

function DashboardImageCard({ imageKey, imageName, uploadedImage }: { imageKey: string | null; imageName: string | null; uploadedImage: string | null }) {
  const image = getDashboardImage(imageKey);
  const imageSource = getStoreImageUrl(uploadedImage);
  const displayImage = imageSource ?? image?.src ?? null;
  const shopVisual = imageKey && imageKey in shopAvatarVisuals
    ? shopAvatarVisuals[imageKey as keyof typeof shopAvatarVisuals]
    : null;
  const ShopIcon = shopVisual?.icon;

  return (
    <section className="h-[230px] min-w-0 w-full overflow-hidden rounded-[1.5rem] border border-orange-100/80 bg-white shadow-[0_10px_22px_rgba(81,52,24,0.05)] sm:h-[210px] md:h-[190px]">
      <Link
        href="/kho-do"
        aria-label={imageKey ? `Đổi ảnh lớn trang chủ: ${imageName ?? "Ảnh đang dùng"}` : "Mở kho đồ và chọn ảnh trang chủ"}
        title={imageKey ? "Đổi ảnh lớn trong kho đồ" : "Chọn ảnh trang chủ trong kho đồ"}
        className="relative flex h-full w-full min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-[1.4rem] bg-orange-50/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
      >
        {displayImage ? (
          <img
            src={displayImage}
            alt={imageName ?? image?.alt ?? "Ảnh trang chủ đã trang bị"}
            className="block h-full w-full object-fill"
          />
        ) : shopVisual && ShopIcon ? (
          <div className={clsx("grid h-full w-full place-items-center bg-gradient-to-br", shopVisual.gradient)}>
            <ShopIcon className={clsx("h-16 w-16 drop-shadow-xl", shopVisual.color)} strokeWidth={1.4} />
          </div>
        ) : (
          <div className="h-full w-full max-w-[164px]">
            <MascotAvatar />
          </div>
        )}
      </Link>
    </section>
  );
}

function StreakCard({ initial }: { initial: AttendanceSummary }) {
  const [attendance, setAttendance] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const version = useRef(0);
  const days = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

  useEffect(() => {
    let active = true;
    async function refresh() {
      if (busy.current || document.visibilityState !== "visible") return;
      const requestVersion = ++version.current;
      try {
        const response = await fetch("/api/attendance", { cache: "no-store" });
        if (!response.ok) return;
        const data = await response.json() as AttendanceSummary;
        if (active && version.current === requestVersion && !busy.current) setAttendance(data);
      } catch { /* Keep the last confirmed status on a transient network failure. */ }
    }
    const timer = setInterval(() => void refresh(), 60_000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    void refresh();
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);

  async function checkIn() {
    if (busy.current || attendance.checkedToday) return;
    busy.current = true;
    version.current += 1;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/attendance", { method: "POST", cache: "no-store" });
      if (!response.ok) throw new Error("Không thể điểm danh. Hãy thử lại.");
      setAttendance(await response.json() as AttendanceSummary);
    } catch {
      setError("Chưa xác nhận điểm danh. Thử lại nhé!");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <section className="relative flex h-[210px] min-w-0 flex-col rounded-[1.5rem] border border-orange-200 bg-gradient-to-br from-white via-orange-50 to-amber-50 p-3.5 shadow-[0_10px_22px_rgba(249,115,22,0.10)] sm:h-[190px]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-black tracking-wide text-slate-800">ĐIỂM DANH HẰNG NGÀY</p>
        <span className="rounded-full bg-orange-100 px-2 py-1 text-[10px] font-bold text-orange-700">Streak</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <Flame aria-hidden="true" className="h-9 w-9 shrink-0 fill-orange-400 text-orange-600 drop-shadow-sm" />
        <div className="min-w-0">
          <p className="text-xl font-black leading-6 text-slate-900">{attendance.streak} <span className="text-sm">ngày</span></p>
          <p className="text-[10px] font-medium text-slate-600">{attendance.checkedToday ? "Đã giữ chuỗi hôm nay!" : "Duy trì chuỗi mỗi ngày"}</p>
        </div>
      </div>
      <div className="mt-2 grid min-w-0 grid-cols-7 gap-1" aria-label="Lịch điểm danh tuần này">
        {attendance.week.map((day, index) => (
          <div key={day.date} className="min-w-0 text-center" aria-label={day.date + (day.checked ? ": đã điểm danh" : day.future ? ": chưa đến ngày" : ": chưa điểm danh")}>
            <Flame aria-hidden="true" strokeWidth={2} className={clsx(
              "mx-auto h-8 w-8 transition-colors min-[375px]:h-9 min-[375px]:w-9",
              day.checked ? "fill-orange-400 text-orange-600 drop-shadow-sm" :
                index === attendance.todayIndex ? "fill-orange-100 text-orange-400" :
                  "fill-slate-200 text-slate-300",
            )} />
            <span className={clsx("block text-[10px] font-bold",
              day.checked || index === attendance.todayIndex ? "text-orange-700" : "text-slate-500",
            )}>{days[index]}</span>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => void checkIn()} disabled={pending || attendance.checkedToday}
        className={clsx("mt-auto flex min-h-8 w-full items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-black transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600",
          attendance.checkedToday ? "bg-emerald-100 text-emerald-800" : "bg-orange-500 text-white hover:bg-orange-600 disabled:opacity-70")}>
        {attendance.checkedToday ? <><Check className="h-4 w-4" /> Đã điểm danh hôm nay</> : pending ? "Đang điểm danh..." : "Điểm danh ngay"}
      </button>
      {error ? <p role="alert" className="absolute inset-x-3 bottom-full mb-1 rounded-lg border border-red-200 bg-white p-2 text-xs font-bold text-red-700 shadow">{error}</p> : null}
    </section>
  );
}

type SupportMessage = {
  id: string;
  sender: "USER" | "AI" | "ADMIN" | "SYSTEM";
  content: string;
  createdAt: string;
};
type SupportHistory = {
  conversation: { id: string; status: "AI" | "WAITING_ADMIN" | "RESOLVED" } | null;
  conversations: Array<{ id: string; status: string; updatedAt: string }>;
  messages: SupportMessage[];
  aiEnabled: boolean;
};

function ChatSupport() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [data, setData] = useState<SupportHistory | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const messageListRef = useRef<HTMLDivElement>(null);

  async function load(id?: string) {
    setLoading(true);
    setError("");
    try {
      const query = id ? `?conversationId=${encodeURIComponent(id)}` : "";
      const response = await fetch(`/api/support/chat${query}`, { cache: "no-store" });
      const result = await response.json() as SupportHistory & { error?: string };
      if (!response.ok) throw new Error(result.error || "Không tải được hội thoại.");
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể kết nối.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (open) void load(); }, [open]);
  // Show Admin replies without asking the student to close the chat or refresh the page.
  useEffect(() => {
    const id = data?.conversation?.id;
    if (!open || !id || data?.conversation?.status !== "WAITING_ADMIN") return;
    const interval = setInterval(() => { void load(id); }, 20_000);
    return () => clearInterval(interval);
  }, [open, data?.conversation?.id, data?.conversation?.status]);
  useEffect(() => {
    if (open && messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
    }
  }, [open, data?.messages]);

  async function act(action: "send" | "escalate" | "new", text?: string) {
    if (sending) return;
    const message = text?.trim().slice(0, 500) ?? "";
    if (action === "send" && !message) return;
    if (action === "escalate" && !data?.conversation) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch("/api/support/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action, ...(data?.conversation && action !== "new" ? { conversationId: data.conversation.id } : {}),
          ...(action === "send" ? { message } : {}),
        }),
      });
      const result = await response.json() as SupportHistory & { error?: string };
      if (!response.ok) throw new Error(result.error || "Không gửi được câu hỏi.");
      setData(result);
      if (action === "send") setDraft("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể kết nối.");
    } finally {
      setSending(false);
    }
  }

  const waiting = data?.conversation?.status === "WAITING_ADMIN";
  return (
    <>
      {open ? (
        <section
          role="dialog"
          aria-label="Chatbot hỗ trợ Educhi"
          className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] flex max-h-[calc(100dvh-7rem)] min-h-0 flex-col overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-[0_18px_50px_rgba(72,44,20,0.24)] sm:inset-x-auto sm:bottom-24 sm:right-6 sm:w-[23rem] sm:max-h-[min(32rem,calc(100dvh-7rem))]"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 bg-orange-500 px-3 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-white">
                <MascotAvatar variant="chat" />
              </span>
              <div className="min-w-0">
                <p className="font-extrabold leading-5">Educhi AI & Admin</p>
                <p className="text-[11px] text-orange-50">{waiting ? "Đang chờ Admin hỗ trợ" : "AI trả lời trước, Admin hỗ trợ khi cần"}</p>
              </div>
            </div>
            <button type="button" aria-label="Đóng chat" onClick={() => setOpen(false)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-white/15">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-2 border-b bg-white px-3 py-2">
            <select aria-label="Lịch sử hội thoại" value={data?.conversation?.id ?? ""} disabled={loading || sending}
              onChange={(event) => { if (event.target.value) void load(event.target.value); }}
              className="min-w-0 flex-1 rounded-lg border border-orange-100 px-2 py-2 text-xs text-slate-700">
              {data?.conversations.length ? data.conversations.map((thread, index) => (
                <option key={thread.id} value={thread.id}>
                  {index === 0 ? "Gần nhất · " : ""}{new Date(thread.updatedAt).toLocaleDateString("vi-VN")}
                  {thread.status === "WAITING_ADMIN" ? " · Chờ Admin" : ""}
                </option>
              )) : <option value="">Chưa có hội thoại</option>}
            </select>
            <button type="button" disabled={sending || loading} onClick={() => void act("new")}
              className="shrink-0 rounded-lg border border-orange-200 px-2.5 py-2 text-xs font-extrabold text-orange-700 disabled:opacity-50">
              + Chat mới
            </button>
          </div>

          <div ref={messageListRef} role="log" aria-live="polite"
            className="min-h-0 max-h-[45dvh] flex-1 space-y-3 overflow-y-auto overscroll-contain bg-orange-50/50 px-3 py-3">
            {!data?.messages.length ? (
              <p className="rounded-xl bg-white p-3 text-sm leading-5 text-slate-700">
                Chào bạn! Hãy đặt câu hỏi học tập hoặc hỏi cách sử dụng Educhi.
              </p>
            ) : null}
            {data?.messages.map((message) => (
              <div key={message.id} className={clsx("flex", message.sender === "USER" ? "justify-end" : "justify-start")}>
                <div className={clsx(
                  "max-w-[92%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2.5 text-sm leading-5 shadow-sm",
                  message.sender === "USER" ? "rounded-br-md bg-orange-500 text-white" : "rounded-tl-md bg-white text-slate-700",
                )}>
                  {message.sender === "ADMIN" ? <p className="mb-1 text-[10px] font-bold text-orange-700">Admin Educhi</p> : null}
                  {message.sender === "AI" ? <p className="mb-1 text-[10px] font-bold text-orange-700">Educhi AI</p> : null}
                  <p>{message.content}</p>
                </div>
              </div>
            ))}
            {loading ? <p className="text-center text-xs text-slate-500">Đang tải…</p> : null}
            {sending ? <p className="text-center text-xs text-slate-500">Đang xử lý câu hỏi…</p> : null}
          </div>

          {error ? <p role="alert" className="bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p> : null}
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-orange-100 bg-white px-3 py-2">
            <span className="text-[10px] text-slate-500">
              {waiting ? "Tin nhắn sẽ đến Admin." : data?.aiEnabled ? "Trợ lý AI · Không gửi mật khẩu hoặc OTP." : "AI chưa bật · Chuyển câu hỏi đến Admin"}
            </span>
            {data?.conversation && !waiting ? (
              <button type="button" onClick={() => void act("escalate")} disabled={sending}
                className="shrink-0 rounded-lg border border-orange-200 px-2 py-1.5 text-[11px] font-extrabold text-orange-700 disabled:opacity-50">
                Nhờ Admin
              </button>
            ) : null}
          </div>
          <form
            onSubmit={(event) => { event.preventDefault(); void act("send", draft); }}
            className="flex shrink-0 items-center gap-2 border-t border-orange-100 bg-white p-3"
          >
            <input aria-label="Nhập câu hỏi cho Educhi" placeholder="Nhập câu hỏi…" maxLength={500}
              value={draft} onChange={(event) => setDraft(event.target.value)}
              className="h-11 min-w-0 flex-1 rounded-xl border border-orange-100 bg-white px-3 text-base text-slate-900 outline-none focus:border-orange-400 sm:text-sm" />
            <button type="submit" aria-label="Gửi tin nhắn" disabled={sending || !draft.trim()}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-orange-500 text-white disabled:opacity-50">
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      ) : (
        <button type="button" onClick={() => setOpen(true)} aria-label="Mở chat hỗ trợ"
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-3 z-[60] grid h-14 w-14 place-items-center overflow-hidden rounded-full border-2 border-orange-300 bg-white shadow-[0_8px_24px_rgba(249,115,22,0.28)] transition hover:-translate-y-1 sm:bottom-6 sm:right-6">
          <MascotAvatar variant="chat" />
        </button>
      )}
    </>
  );
}

function ExamCenter({ exams }: { exams: ExamItem[] }) {
  return (
    <section className="rounded-[1.5rem] border border-orange-100 bg-white p-4 shadow-[0_10px_26px_rgba(81,52,24,0.05)]">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-black text-slate-900">Đề thi gợi ý cho bạn</h2>
      </div>
      <div className="mt-4 space-y-3">
        {exams.slice(0, 3).map((exam, index) => (
          <div key={exam.id} className="rounded-xl border border-orange-100 bg-orange-50/30 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex rounded-full border border-orange-200 bg-white px-2.5 py-1 text-[10px] font-extrabold tracking-wide text-orange-600">
                  {exam.type === "MOCK" ? "TRẮC NGHIỆM" : "KIỂM TRA"}
                </span>
                <h3 className="mt-2 line-clamp-2 text-xs font-extrabold leading-5 text-slate-800">{exam.title}</h3>
              </div>
              <span className="flex shrink-0 items-center gap-0.5 text-amber-400" aria-label={`${5 - (index % 3)} trên 5 sao`}>
                {[0, 1, 2, 3, 4].map((star) => (
                  <Star key={star} className={clsx("h-3.5 w-3.5", star < 5 - (index % 3) && "fill-current")} />
                ))}
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Clock3 className="h-4 w-4" /> {exam.durationMinutes} phút
              </span>
              <Link href={`/exams/${exam.id}`} className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-white px-3 py-2 text-xs font-extrabold text-orange-600 shadow-sm transition hover:bg-orange-500 hover:text-white">
                <Play className="h-3 w-3 fill-current" /> Bắt đầu
              </Link>
            </div>
          </div>
        ))}
        {!exams.length ? <p className="py-6 text-sm text-slate-500">Chưa có đề phù hợp để gợi ý.</p> : null}
      </div>
    </section>
  );
}

export function StudentDashboard({
  defaultGrade,
  firstName,
  greeting,
  dashboardImageKey,
  dashboardImageName,
  dashboardUploadedImage,
  attendance,
  continueLearning,
  subjects,
  exams,
  rankingScope = "THPTQG · Tất cả môn",
  rankings = [],
}: DashboardProps) {
  // The saved profile grade is the home default; selecting another grade is temporary.
  const defaultClass = getDefaultDashboardClass(defaultGrade);
  const [activeGroup, setActiveGroup] = useState(defaultClass.groupId as string);
  const currentGroup = useMemo(() => studyGroups.find((group) => group.id === activeGroup) ?? studyGroups[0], [activeGroup]);
  const [activeClass, setActiveClass] = useState(defaultClass.className as string);
  const visibleSubjects = useMemo(() => getDashboardSubjects(subjects, activeGroup), [subjects, activeGroup]);
  const showingSpecialExams = activeGroup === "national-exam" && activeClass === "Kỳ thi riêng";
  const [activeSubject, setActiveSubject] = useState(getDashboardSubjects(subjects, defaultClass.groupId)[0]?.slug ?? "");
  const [communityMessages, setCommunityMessages] = useState<CommunityMessage[]>([]);
  const communityListRef = useRef<HTMLDivElement>(null);
  const followCommunityRef = useRef(true);
  const communityReadBusy = useRef(false);
  const communityWriteBusy = useRef(false);
  const communityReadVersion = useRef(0);
  const [communityDraft, setCommunityDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<CommunityMessage | null>(null);
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<CommunityReportType>("PRIVACY");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSending, setReportSending] = useState(false);
  const [reportNotice, setReportNotice] = useState("");

  function selectGroup(group: (typeof studyGroups)[number]) {
    setActiveGroup(group.id);
    setActiveClass(group.classes[0]);
    setActiveSubject(getDashboardSubjects(subjects, group.id)[0]?.slug ?? "");
  }

  function selectClass(className: string) {
    setActiveClass(className);
    setActiveSubject(visibleSubjects[0]?.slug ?? "");
  }

  const [communityError, setCommunityError] = useState("");
  const [communitySending, setCommunitySending] = useState(false);
  const [communityLoading, setCommunityLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let nearChat = false;
    let controller: AbortController | undefined;
    async function loadCommunity() {
      if (!active || !nearChat || document.visibilityState !== "visible" ||
        communityReadBusy.current || communityWriteBusy.current) return;
      communityReadBusy.current = true;
      const readVersion = ++communityReadVersion.current;
      controller = new AbortController();
      try {
        const response = await fetch("/api/community", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("Không tải được tin nhắn cộng đồng.");
        const data = await response.json() as { messages: CommunityMessage[] };
        if (active && readVersion === communityReadVersion.current && !communityWriteBusy.current) {
          setCommunityMessages(data.messages);
          setCommunityError("");
        }
      } catch (error) {
        if (active && readVersion === communityReadVersion.current && !communityWriteBusy.current) {
          setCommunityError(error instanceof Error ? error.message : "Không kết nối được cộng đồng.");
        }
      } finally {
        if (active) {
          communityReadBusy.current = false;
          setCommunityLoading(false);
        }
      }
    }

    const list = communityListRef.current;
    const observer = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([entry]) => {
      nearChat = entry.isIntersecting;
      if (nearChat) void loadCommunity();
    }, { rootMargin: "240px 0px" }) : null;
    if (observer && list) observer.observe(list);
    else { nearChat = true; void loadCommunity(); }
    const timer = setInterval(() => void loadCommunity(), 5000);
    const onVisibility = () => void loadCommunity();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      controller?.abort();
      communityReadBusy.current = false;
      observer?.disconnect();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    const list = communityListRef.current;
    if (!communityLoading && list && followCommunityRef.current) {
      list.scrollTop = list.scrollHeight;
    }
  }, [communityMessages, communityLoading]);

  async function sendCommunityReport() {
    if (!reportTargetId || reportSending) return;
    setReportSending(true);
    setReportNotice("");
    try {
      const response = await fetch("/api/community/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: reportTargetId, reason: reportReason, details: reportDetails }),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error || "Không gửi được báo cáo.");
      setReportNotice(result.message || "Báo cáo đã được tiếp nhận.");
      setReportTargetId(null);
      setReportDetails("");
    } catch (error) {
      setReportNotice(error instanceof Error ? error.message : "Lỗi gửi báo cáo.");
    } finally { setReportSending(false); }
  }

  async function sendCommunityMessage() {
    const text = communityDraft.trim();
    if (!text || communityWriteBusy.current) return;
    communityWriteBusy.current = true;
    communityReadVersion.current += 1;
    setCommunitySending(true);
    try {
      const response = await fetch("/api/community", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, replyToId: replyTarget?.id }),
      });
      const data = await response.json() as { messages?: CommunityMessage[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Không gửi được tin nhắn.");
      followCommunityRef.current = true;
      setCommunityMessages(data.messages || []);
      setCommunityLoading(false);
      setCommunityDraft("");
      setReplyTarget(null);
      setCommunityError("");
    } catch (error) {
      setCommunityError(error instanceof Error ? error.message : "Không gửi được tin nhắn.");
    } finally {
      communityWriteBusy.current = false;
      setCommunitySending(false);
    }
  }

  return (
    <div className="student-dashboard min-h-screen min-w-0 max-w-full overflow-x-clip bg-orange-50/40 pb-20">
      <div className="mx-auto max-w-[1480px] px-4 py-7 sm:px-6 lg:px-8">
        <div className="grid w-full min-w-0 grid-cols-1 items-stretch gap-4 md:grid-cols-3">
          <DashboardImageCard imageKey={dashboardImageKey} imageName={dashboardImageName} uploadedImage={dashboardUploadedImage ?? null} />
          <section className="relative hidden h-[210px] min-w-0 overflow-hidden rounded-[1.5rem] border border-orange-100/80 bg-white p-4 shadow-[0_10px_22px_rgba(81,52,24,0.05)] sm:h-[190px] md:flex">
            <div className="absolute -right-14 -top-16 h-40 w-40 rounded-full bg-orange-100/60 blur-2xl" />
            <div className="relative flex min-w-0 flex-1 flex-col justify-center">
              <h1 className="text-lg font-black leading-tight tracking-tight text-slate-950 sm:text-xl">
                {greeting}<br /><span className="text-orange-500">{firstName}!</span>
              </h1>
              <p className="mt-3 max-w-xl text-xs leading-5 text-slate-500 sm:text-sm">Dữ liệu tiến độ được cập nhật từ bài làm của bạn.</p>
              <Link href={continueLearning.href} className="mt-3 inline-flex w-fit items-center gap-2 rounded-xl bg-orange-500 px-3.5 py-2 text-[11px] font-extrabold text-white shadow-lg shadow-orange-200 transition hover:-translate-y-0.5 hover:bg-orange-600">
                Học tiếp bài {continueLearning.title}<ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </section>
          <StreakCard initial={attendance} />
        </div>

        <section id="mon-hoc" className="-mx-4 mt-6 scroll-mt-20 bg-[#fffdf0] px-4 py-6 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          <div className={clsx("mx-auto grid min-w-0 max-w-[1180px] items-start gap-5", !showingSpecialExams && "lg:grid-cols-[minmax(0,760px)_minmax(320px,360px)]")}>
            <div className="min-w-0">
          <div className="grid grid-cols-2 gap-2 pb-2 sm:flex sm:justify-center sm:gap-3 sm:overflow-x-auto">
            {studyGroups.map((group) => {
              const active = group.id === activeGroup;
              return (
                <button key={group.id} type="button" onClick={() => selectGroup(group)} className={clsx(
                  "flex min-h-[40px] shrink-0 items-center justify-center rounded-full border px-3 py-1.5 text-center text-xs font-extrabold transition-all duration-200 sm:min-h-[44px] sm:px-5 sm:py-2 lg:px-6",
                  active
                    ? "border-orange-500 bg-orange-500 text-white shadow-md shadow-orange-200"
                    : "border-slate-200 bg-white text-slate-700 hover:border-orange-200 hover:text-orange-600",
                )}>
                  {group.label}
                </button>
              );
            })}
          </div>
          <div className="mx-auto mt-4 flex max-w-3xl flex-wrap justify-center gap-2">
            {currentGroup.classes.map((className) => (
              <button
                key={className}
                type="button"
                onClick={() => selectClass(className)}
                className={clsx(
                  "min-w-[70px] rounded-full border px-3 py-1.5 text-xs font-extrabold transition-all duration-200 sm:min-w-[74px] sm:px-4 sm:py-2",
                  activeClass === className
                    ? "border-blue-500 bg-blue-500 text-white shadow-md shadow-blue-200"
                    : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600",
                )}
              >
                {className}
              </button>
            ))}
          </div>
          {showingSpecialExams ? (
            <div className="mx-auto mt-5 w-full max-w-[850px]">
              <nav aria-label="Các kỳ thi riêng" className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-6 lg:gap-4">
                {specialExamTracks.map((track, index) => (
                  <Link
                    key={track.id}
                    data-testid="special-exam-track"
                    href={`/exams/special/${track.slug}`}
                    className={clsx(
                      "group flex min-h-[130px] w-full flex-col items-center justify-center gap-2 rounded-[1.5rem] border border-orange-100 bg-white px-3 py-4 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-blue-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 sm:min-h-[154px] lg:col-span-2",
                      index === 3 && "lg:col-start-2",
                      index === 4 && "col-span-2 max-w-[240px] justify-self-center sm:max-w-[290px] lg:col-start-4 lg:max-w-none",
                    )}
                  >
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-600 group-hover:text-white">
                      <GraduationCap className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <span className="text-base font-black text-slate-900 transition-colors group-hover:text-blue-600 sm:text-lg">{track.label}</span>
                    <span className="text-[11px] font-semibold leading-tight text-slate-500 sm:text-xs">{track.description}</span>
                  </Link>
                ))}
              </nav>
            </div>
          ) : (
          <div className="mx-auto mt-5 grid max-w-[690px] grid-cols-2 justify-items-center gap-2 sm:grid-cols-3 sm:gap-3">
            {visibleSubjects.map((subject) => {
              const visual = getItemVisual(subject.name, subject.slug);
              const ItemIcon = visual.icon;
              const active = activeSubject === subject.slug;

              return (
                <Link
                  key={subject.slug}
                  href={`/subjects/${subject.slug}?level=${encodeURIComponent(activeGroup)}&grade=${encodeURIComponent(activeClass)}`}
                  onClick={() => setActiveSubject(subject.slug)}
                  className={clsx(
                    "group flex min-h-[112px] w-full max-w-[165px] flex-col items-center justify-center rounded-xl border bg-white px-2 py-2.5 text-center shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-md sm:min-h-[124px] sm:rounded-[1.35rem] sm:px-3 sm:py-3.5",
                    active
                      ? "border-blue-400 ring-4 ring-blue-100"
                      : "border-white hover:border-orange-100",
                  )}
                >
                  <span
                    className={clsx(
                      "grid h-[52px] w-[52px] place-items-center overflow-hidden rounded-xl bg-gradient-to-br transition-transform duration-200 group-hover:scale-105 sm:h-[58px] sm:w-[58px] sm:rounded-[1rem]",
                      visual.className,
                    )}
                  >
                    {visual.imageSrc ? (
                      <img src={visual.imageSrc} alt={`Ảnh môn ${subject.name}`} className="h-full w-full object-cover" />
                    ) : (
                      <ItemIcon className="h-6 w-6" strokeWidth={1.8} />
                    )}
                  </span>
                  <span className={clsx("mt-3 text-xs font-extrabold", active ? "text-blue-600" : "text-slate-900")}>
                    {subject.name}
                  </span>
                </Link>
              );
            })}
          </div>
          )}
          {!showingSpecialExams && !visibleSubjects.length ? (
            <p className="mx-auto mt-5 max-w-xl rounded-2xl border border-dashed border-orange-200 bg-white px-5 py-8 text-center text-sm font-semibold text-slate-500">
              Chưa có môn học phù hợp trong cơ sở dữ liệu. Quản trị viên có thể bổ sung môn học để hiển thị tại đây.
            </p>
          ) : null}
          {!showingSpecialExams && visibleSubjects.length > 0 && visibleSubjects.length < getSubjectCatalogSize(activeGroup) ? (
            <p className="mt-4 text-center text-xs text-slate-500">
              Một số môn của cấp học này chưa có trong cơ sở dữ liệu nên chưa thể mở nội dung.
            </p>
          ) : null}
            </div>
            {!showingSpecialExams ? <ExamCenter exams={exams} /> : null}
          </div>
        </section>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
          <section id="cong-dong" className="scroll-mt-24 rounded-[2.25rem] border border-orange-100/80 bg-white p-4 shadow-[0_10px_28px_rgba(81,52,24,0.055)] sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-orange-500">Cộng đồng</p>
                <h2 className="mt-1 text-xl font-black text-slate-800">Giao lưu học tập</h2>
              </div>
              <span className="grid h-10 w-10 place-items-center rounded-[1.15rem] bg-orange-50 text-orange-500"><MessageCircleMore className="h-5 w-5" /></span>
            </div>
            <div ref={communityListRef} onScroll={(event) => {
              const list = event.currentTarget;
              followCommunityRef.current = list.scrollHeight - list.scrollTop - list.clientHeight <= 64;
            }} className="mt-5 max-h-[360px] space-y-3 overflow-y-auto pr-1">
              {communityLoading ? <p className="text-sm text-slate-400">Đang tải tin nhắn...</p> : null}
              {!communityLoading && communityMessages.length === 0 ? <p className="text-sm text-slate-400">Chưa có tin nhắn. Hãy bắt đầu cuộc trò chuyện!</p> : null}
              {communityMessages.map((message, index) => (
                <div key={message.id} className={clsx("flex gap-3", index === 1 && "sm:pl-10")}>
                  <span className={clsx("grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-extrabold", message.color)}>{message.initials}</span>
                  <div className="min-w-0 flex-1 rounded-[1.35rem] rounded-tl-md bg-slate-50 px-4 py-3">
                    {message.replyTo ? (
                      <div className="mb-2 rounded-xl border-l-4 border-orange-300 bg-white px-3 py-2 text-xs text-slate-500">
                        <span className="font-extrabold text-orange-600">{message.replyTo.name}</span>
                        <p className="mt-0.5 line-clamp-1">{message.replyTo.text}</p>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-extrabold text-slate-700">{message.name}</p>
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setReplyTarget(message)} className="text-[11px] font-bold text-orange-500 hover:text-orange-600">Trích dẫn</button>
                        <button type="button" onClick={() => { setReportTargetId(message.id); setReportNotice(""); }}
                          className="text-[11px] font-semibold text-slate-500 hover:text-red-600"
                          aria-label={"Báo cáo tin nhắn của " + message.name}>Báo cáo</button>
                        <span className="text-[11px] text-slate-400">{new Date(message.time).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                    </div>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{message.text}</p>
                  </div>
                </div>
              ))}
            </div>
            {reportTargetId ? (
              <div className="mt-3 space-y-3 rounded-2xl border border-red-100 bg-red-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-extrabold text-slate-800">Báo cáo tin nhắn không phù hợp</p>
                  <button type="button" onClick={() => setReportTargetId(null)} className="text-xs font-bold text-slate-500">Hủy</button>
                </div>
                <label className="block text-xs font-bold text-slate-600">Lý do
                  <select value={reportReason} onChange={(event) => setReportReason(event.target.value as CommunityReportType)}
                    className="mt-1 block w-full rounded-xl border bg-white p-2.5 text-sm font-medium">
                    {communityReportOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-bold text-slate-600">Mô tả bổ sung (tùy chọn)
                  <textarea rows={2} maxLength={500} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)}
                    className="mt-1 block w-full rounded-xl border bg-white p-2.5 text-sm"
                    placeholder="Nêu rõ vấn đề, không gửi thêm thông tin nhạy cảm." />
                </label>
                <button type="button" disabled={reportSending} onClick={() => void sendCommunityReport()}
                  className="rounded-xl bg-red-600 px-4 py-2.5 text-xs font-black text-white disabled:opacity-50">
                  {reportSending ? "Đang gửi..." : "Gửi báo cáo cho Admin"}
                </button>
              </div>
            ) : null}
            {reportNotice ? <p role="status" className="mt-2 rounded-xl bg-orange-50 p-3 text-xs text-slate-700">{reportNotice}</p> : null}
            {communityError ? <p role="alert" className="mt-2 text-xs text-red-600">{communityError}</p> : null}
            {replyTarget ? (
              <div className="mt-4 flex items-start justify-between gap-3 rounded-2xl bg-orange-50 px-4 py-3 text-xs text-slate-600">
                <div>
                  <p className="font-extrabold text-orange-600">Đang trả lời {replyTarget.name}</p>
                  <p className="mt-1 line-clamp-1">{replyTarget.text}</p>
                </div>
                <button type="button" onClick={() => setReplyTarget(null)} className="rounded-full p-1 text-slate-400 hover:bg-white hover:text-orange-500" aria-label="Bỏ trích dẫn"><X className="h-4 w-4" /></button>
              </div>
            ) : null}
            <div className="mt-4 flex gap-2 border-t border-slate-100 pt-4">
              <input
                value={communityDraft}
                onChange={(event) => setCommunityDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") sendCommunityMessage();
                }}
                placeholder="Chia sẻ điều bạn đang thắc mắc..."
                className="min-w-0 flex-1 rounded-[1.35rem] border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-orange-400 focus:bg-white"
              />
              <button type="button" onClick={sendCommunityMessage} disabled={communitySending} aria-label="Gửi tin nhắn" className="grid h-11 w-11 place-items-center rounded-[1.25rem] bg-orange-500 text-white transition hover:bg-orange-600"><Send className="h-4 w-4" /></button>
            </div>
            <p className="mt-2 text-[11px] leading-5 text-slate-500">Tin nhắn có thể được mọi thành viên đọc. Tên theo hồ sơ của bạn hiển thị với mọi thành viên. Không gửi số điện thoại, địa chỉ, tên trường hoặc thông tin riêng tư.</p>
          </section>

          <aside className="space-y-6">
            <section className="rounded-[2rem] border border-orange-100/80 bg-white p-5 shadow-[0_12px_35px_rgba(81,52,24,0.06)] sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-orange-500">{rankingScope}</p>
                  <h2 className="mt-1 text-xl font-black text-slate-800">Bảng xếp hạng</h2>
                </div>
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-50 text-amber-500"><Trophy className="h-5 w-5 fill-amber-400" /></span>
              </div>
              <div className="mt-5 space-y-3">
                {rankings.map((rankedUser, index) => (
                  <div key={rankedUser.rank} className="flex items-center gap-3 rounded-2xl p-2 transition hover:bg-orange-50/60">
                    <span className={clsx(
                      "w-7 text-center text-sm font-black",
                      rankedUser.rank === 1 ? "text-amber-500" : rankedUser.rank === 2 ? "text-slate-400" : rankedUser.rank === 3 ? "text-orange-400" : "text-slate-400",
                    )}>#{rankedUser.rank}</span>
                    <span className={clsx("grid h-10 w-10 place-items-center rounded-full text-xs font-extrabold", rankingColors[index % rankingColors.length])}>
                      {getInitials(rankedUser.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-slate-700">{rankedUser.name}</p>
                      <p className="text-xs text-slate-400">{rankedUser.score} điểm</p>
                    </div>
                    {rankedUser.rank === 1 ? <BellRing className="h-4 w-4 text-amber-400" /> : null}
                  </div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </div>
      <ChatSupport />
    </div>
  );
}
