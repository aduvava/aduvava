"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, RefreshCw, Search, Trash2, UploadCloud, X, BookOpenCheck, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { importAdminExamFile, type ImportedExamQuestion } from "@/lib/admin-exam-file-import";
import { buildReadingExcelTemplate } from "@/lib/reading-template";
import { specialExamTracks, type SpecialExamTrack, getSpecialExamTrack } from "@/lib/special-exam-tracks";
import { getAssessmentRule } from "@/lib/special-exam-rules";
import { defaultGradeForExamLevel, gradesForExamLevel } from "@/lib/exam-grade";
import { EXAM_CONTENT_MODES, type ExamContentMode, typeForContentMode } from "@/lib/exam-content-mode";

type Level = "THCS" | "THPT" | "EXAM_10" | "THPTQG" | null;
type Family = "THPTQG" | "DGNL";
type ExamType = "MOCK" | "PREDICTION" | "PRACTICE";
type Access = "FREE" | "PRO";
type Subject = { id: string; name: string; family: Family };
type Exam = {
  id: string; code: string; slug: string; title: string; description: string;
  family: Family; type: ExamType; contentMode: ExamContentMode; accessLevel: Access; year: number;
  durationMinutes: number; educationLevel: Level; grade: string | null; specialExamTrack: SpecialExamTrack | null; targetScore: number | null;
  subjectId: string; isPublished: boolean; ownerId: string | null; examStructure?: { variantId?: string } | null;
  subject: Subject;
  _count: { questions: number; attempts: number };
};
type Draft = {
  title: string; description: string; code: string; slug: string;
  type: ExamType; contentMode: ExamContentMode; accessLevel: Access; year: number; durationMinutes: number;
  educationLevel: Level; grade: string | null; specialExamTrack: SpecialExamTrack | null; specialExamVariant: string; targetScore: string; subjectId: string; isPublished: boolean;
};

const newDraft = (): Draft => ({
  title: "", description: "", code: "", slug: "", type: "PRACTICE", contentMode: "TOPIC",
  accessLevel: "FREE", year: new Date().getFullYear(), durationMinutes: 45,
  educationLevel: "THCS", grade: null, specialExamTrack: null, specialExamVariant: "", targetScore: "", subjectId: "", isPublished: false,
});
const field = "w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100";
const label = "grid gap-1.5 text-sm font-bold text-slate-700";
const levelName: Record<NonNullable<Level>, string> = {
  THCS: "Trung học cơ sở", THPT: "Trung học phổ thông",
  EXAM_10: "Ôn thi vào lớp 10", THPTQG: "Ôn thi THPTQG",
};
const slugify = (value: string) => value.normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

async function apiMessage(response: Response) {
  const data = await response.json().catch(() => ({}));
  return typeof data.error === "string" ? data.error : "Không lưu được dữ liệu. Hãy thử lại.";
}

export function ExamManager() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [items, setItems] = useState<Exam[]>([]);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [draft, setDraft] = useState<Draft>(newDraft);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [modeFilter, setModeFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [fileQuestions, setFileQuestions] = useState<ImportedExamQuestion[] | null>(null);
  const [selectedFileName, setSelectedFileName] = useState("");
  const [parsingFile, setParsingFile] = useState(false);
  const pageSize = 30;

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ managed: "1", page: String(page), pageSize: String(pageSize) });
      if (query) params.set("q", query);
      if (level) params.set("level", level);
      if (gradeFilter) params.set("grade", gradeFilter);
      if (modeFilter) params.set("contentMode", modeFilter);
      if (subjectFilter) params.set("subjectId", subjectFilter);
      const response = await fetch("/api/admin/exams?" + params, { cache: "no-store" });
      if (!response.ok) throw new Error(await apiMessage(response));
      const data = await response.json();
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể tải danh sách đề.");
    }
  }, [page, query, level, gradeFilter, modeFilter, subjectFilter]);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    async function getSubjects() {
      try {
        const response = await fetch("/api/admin/subjects", { cache: "no-store" });
        if (!response.ok) throw new Error(await apiMessage(response));
        const data = await response.json();
        setSubjects((data.items ?? []).map((s: Subject) => ({ id: s.id, name: s.name, family: s.family })));
      } catch (error) { setMessage(error instanceof Error ? error.message : "Không tải được danh sách môn."); }
    }
    void getSubjects();
  }, []);

  function setValue<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }
  function reset() {
    setEditing(null);
    setDraft(newDraft());
    setFileQuestions(null);
    setSelectedFileName("");
  }
  async function downloadReadingTemplate() {
    try {
      const blob = await buildReadingExcelTemplate();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "mau-de-tieng-anh-bai-doc.xlsx";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setMessage("Không tạo được file mẫu Excel.");
    }
  }
  async function uploadQuestions(file?: File) {
    if (!file) return;
    if (draft.specialExamTrack) {
      setFileQuestions(null);
      setSelectedFileName(file.name);
      setMessage("Đề " + draft.specialExamTrack + " có câu hỏi ngoài dạng A–D. Hãy sử dụng trang Nhập đề HSA · TSA · V-ACT · QDA · BCA.");
      return;
    }
    setFileQuestions(null);
    setSelectedFileName(file.name);
    setParsingFile(true);
    setMessage("Đang đọc file đề thi...");
    try {
      const parsed = await importAdminExamFile(file);
      setFileQuestions(parsed);
      setMessage(`Đã đọc ${parsed.length} câu hỏi. Kiểm tra lại thông tin rồi tạo đề.`);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Không đọc được file. Hãy kiểm tra định dạng.";
      setMessage(/(?:hsa|tsa|v.?act|qda|dgnl|bca)/i.test(file.name) && /cần đủ nội dung, 4 phương án/i.test(detail)
        ? detail + " Đề kỳ thi riêng có câu điền số: vui lòng nhập tại trang Nhập đề HSA · TSA · V-ACT · QDA · BCA."
        : detail);
    } finally {
      setParsingFile(false);
    }
  }
  function edit(exam: Exam) {
    setFileQuestions(null);
    setSelectedFileName("");
    setEditing(exam);
    setDraft({
      title: exam.title, description: exam.description, code: exam.code, slug: exam.slug,
      type: exam.type, contentMode: exam.contentMode, accessLevel: exam.accessLevel, year: exam.year,
      durationMinutes: exam.durationMinutes, educationLevel: exam.educationLevel,
      grade: exam.grade ?? null, specialExamTrack: exam.specialExamTrack,
      specialExamVariant: exam.examStructure?.variantId ?? "",
      targetScore: exam.targetScore === null ? "" : String(exam.targetScore),
      subjectId: exam.subjectId, isPublished: exam.isPublished,
    });
    setMessage("Đang chỉnh sửa: " + exam.title);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = subjects.find((item) => item.id === draft.subjectId);
    if (!subject) return setMessage("Vui lòng chọn môn học hợp lệ.");
    if (!draft.title.trim()) return setMessage("Vui lòng nhập tên đề thi.");
    if (draft.specialExamTrack && !editing) return setMessage("Hãy sử dụng trang Nhập đề HSA · TSA · V-ACT · QDA · BCA để nhập trọn bộ câu hỏi.");
    if (draft.specialExamTrack && draft.educationLevel !== null) return setMessage("Hãy chọn cấp học: Không phân loại cho kỳ thi riêng.");
    if (draft.specialExamTrack && !draft.specialExamVariant) return setMessage("Hãy chọn tổ hợp/mã bài thi ĐGNL.");
    if (draft.specialExamTrack && draft.contentMode !== "EXAM") return setMessage("Đề ĐGNL đầy đủ phải thuộc mục Theo kỳ thi.");
    if (draft.specialExamTrack && !editing && draft.isPublished) return setMessage("Đề ĐGNL mới phải tạo nháp và kiểm tra cấu trúc trước khi xuất bản.");
    if (draft.educationLevel && !draft.grade) return setMessage("Hãy chọn lớp cho đề thi.");
    if (!Number.isInteger(draft.year) || draft.year < 2000 || draft.year > 2200 ||
        !Number.isInteger(draft.durationMinutes) || draft.durationMinutes < 1 || draft.durationMinutes > 600) {
      return setMessage("Năm hoặc thời gian làm bài không hợp lệ.");
    }
    const score = draft.targetScore.trim() ? Number(draft.targetScore) : null;
    if (score !== null && (!Number.isFinite(score) || score < 0)) {
      return setMessage("Điểm mục tiêu phải là số không âm.");
    }
    const suffix = Date.now().toString(36);
    const data = {
      title: draft.title.trim(), description: draft.description.trim(),
      family: draft.specialExamTrack ? "DGNL" : subject.family, type: typeForContentMode(draft.contentMode, draft.type), contentMode: draft.contentMode, accessLevel: draft.accessLevel,
      year: draft.year, durationMinutes: draft.durationMinutes,
      educationLevel: draft.educationLevel, grade: draft.grade, specialExamTrack: draft.specialExamTrack,
      ...(draft.specialExamTrack && (!editing || draft.specialExamVariant !== editing.examStructure?.variantId)
        ? { examStructure: { variantId: draft.specialExamVariant } } : {}), targetScore: score,
      subjectId: draft.subjectId, isPublished: draft.isPublished,
      code: editing ? draft.code.trim() : "ADMIN-" + suffix.toUpperCase(),
      slug: editing ? draft.slug.trim() : (slugify(draft.title) || "de-thi") + "-" + suffix,
    };
    if (!data.code || !data.slug) return setMessage("Mã đề và đường dẫn không được để trống.");
    setBusy(true); setMessage("Đang lưu đề thi...");
    try {
      const url = editing ? "/api/admin/exams/" + encodeURIComponent(editing.id)
        : fileQuestions ? "/api/admin/exams/import" : "/api/admin/exams";
      const response = await fetch(url, {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fileQuestions && !editing ? { metadata: data, questions: fileQuestions } : data),
      });
      if (!response.ok) throw new Error(await apiMessage(response));
      setMessage(editing ? "Đã lưu thay đổi đề thi."
        : fileQuestions ? `Đã tạo đề và nhập đủ ${fileQuestions.length} câu hỏi.`
        : "Đã tạo đề. Bạn có thể thêm câu hỏi trong mục Câu hỏi.");
      reset();
      setPage(1);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không lưu được đề thi.");
    } finally { setBusy(false); }
  }

  async function updateGrade(exam: Exam, grade: string | null) {
    if (exam.grade === grade) return;
    setBusy(true);
    setMessage("Đang cập nhật lớp cho đề...");
    try {
      const response = await fetch("/api/admin/exams/" + encodeURIComponent(exam.id), {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grade }),
      });
      if (!response.ok) throw new Error(await apiMessage(response));
      setMessage("Đã sửa lớp của đề \"" + exam.title + "\". Câu hỏi và lịch sử làm bài được giữ nguyên.");
      await load();
      if (editing?.id === exam.id) {
        setDraft((current) => ({ ...current, grade }));
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không thể cập nhật lớp.");
    } finally {
      setBusy(false);
    }
  }

  async function updateContentMode(exam: Exam, contentMode: ExamContentMode) {
    if (exam.contentMode === contentMode) return;
    setBusy(true);
    setMessage("Đang chuyển nhóm đề thi...");
    try {
      const response = await fetch("/api/admin/exams/" + encodeURIComponent(exam.id), {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contentMode }),
      });
      if (!response.ok) throw new Error(await apiMessage(response));
      setMessage("Đã chuyển đề \"" + exam.title + "\" sang " + (contentMode === "TOPIC" ? "Theo chuyên đề." : "Theo kỳ thi."));
      if (editing?.id === exam.id) {
        setDraft((current) => ({ ...current, contentMode, type: typeForContentMode(contentMode, current.type) }));
      }
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không đổi được loại đề.");
    } finally { setBusy(false); }
  }

  async function togglePublication(exam: Exam) {
    const isPublished = !exam.isPublished;
    setBusy(true);
    setMessage(isPublished ? "Đang kiểm tra và đăng đề..." : "Đang ẩn đề...");
    try {
      const response = await fetch("/api/admin/exams/" + encodeURIComponent(exam.id), {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished }),
      });
      if (!response.ok) throw new Error(await apiMessage(response));
      setItems((current) => current.map((item) => item.id === exam.id ? { ...item, isPublished } : item));
      if (editing?.id === exam.id) {
        setEditing((current) => current?.id === exam.id ? { ...current, isPublished } : current);
        setDraft((current) => ({ ...current, isPublished }));
      }
      setMessage((isPublished ? "Đã đăng đề: " : "Đã ẩn đề: ") + exam.title);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không đổi được trạng thái đề.");
    } finally { setBusy(false); }
  }

  async function remove(exam: Exam) {
    const attempts = exam._count.attempts;
    const answer = window.prompt(
      "XÓA VĨNH VIỄN đề: " + exam.title + "\n" +
      "Sẽ xóa " + exam._count.questions + " câu hỏi" +
      (attempts ? " và " + attempts + " lượt làm cùng kết quả học viên." : ".") +
      "\nNhập chính xác TÊN ĐỀ để xác nhận:",
    );
    if (answer !== exam.title) {
      if (answer !== null) setMessage("Tên đề không khớp. Chưa xóa dữ liệu.");
      return;
    }
    if (attempts > 0 && !window.confirm("Đề đã có " + attempts + " lượt làm. Toàn bộ điểm và lịch sử của học viên sẽ mất vĩnh viễn. Bạn có chắc chắn muốn xóa?")) return;
    setBusy(true); setMessage("Đang xóa đề thi...");
    try {
      const url = "/api/admin/exams/" + encodeURIComponent(exam.id) +
        (attempts > 0 ? "?confirm=DELETE_WITH_RESULTS" : "");
      const response = await fetch(url, { method: "DELETE" });
      if (!response.ok) throw new Error(await apiMessage(response));
      if (editing?.id === exam.id) reset();
      setMessage("Đã xóa vĩnh viễn đề " + exam.title + ".");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không xóa được đề.");
    } finally { setBusy(false); }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(320px,.86fr)_minmax(360px,1.14fr)]">
      <section className="h-fit rounded-[1.75rem] border border-orange-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-slate-950">{editing ? "Chỉnh sửa đề thi" : "Tạo đề thi mới"}</h2>
          </div>
          {editing ? <button type="button" onClick={reset} className="flex items-center gap-1 text-xs font-black text-orange-600"><X className="h-4 w-4" /> Hủy sửa</button> : null}
        </div>
        <form className="mt-5 grid gap-4" onSubmit={submit}>
          <label className={label}>Tên đề thi
            <input className={field} required maxLength={250} value={draft.title} onChange={(e) => setValue("title", e.target.value)} placeholder="Ví dụ: Kiểm tra giữa kì 1 - Toán 9" />
          </label>
          <label className={label}>Mô tả đề thi
            <textarea rows={3} className={field} maxLength={20000} value={draft.description} onChange={(e) => setValue("description", e.target.value)} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>Cấp học / kỳ thi
              <select className={field} value={draft.educationLevel ?? ""} onChange={(e) => {
                const next = (e.target.value || null) as Level;
                setDraft((current) => ({ ...current, educationLevel: next, grade: defaultGradeForExamLevel(next), specialExamTrack: next ? null : current.specialExamTrack }));
              }}>
                <option value="">Không phân loại</option>
                {Object.entries(levelName).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
              </select>
            </label>
            <label className={label}>Lớp / nhóm thi
              <select className={field} value={draft.grade ?? ""} required={Boolean(draft.educationLevel)} disabled={!draft.educationLevel || Boolean(draft.specialExamTrack)} onChange={(e) => setValue("grade", e.target.value || null)}>
                <option value="">{draft.specialExamTrack ? "Không áp dụng" : "Chọn lớp"}</option>
                {gradesForExamLevel(draft.educationLevel).map((grade) => <option key={grade} value={grade}>{grade}</option>)}
              </select>
            </label>
            <label className={label}>Môn học
              <select className={field} required value={draft.subjectId} onChange={(e) => setValue("subjectId", e.target.value)}>
                <option value="">Chọn môn học</option>
                {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
            </label>
            <label className={label}>Kỳ thi riêng (tùy chọn)
              <select className={field} value={draft.specialExamTrack ?? ""} onChange={(e) => {
                const next = (e.target.value || null) as SpecialExamTrack | null;
                setDraft((current) => ({
                  ...current, specialExamTrack: next,
                  specialExamVariant: next ? getAssessmentRule(next)?.variants[0]?.id ?? "" : "",
                  contentMode: next ? "EXAM" : current.contentMode,
                  type: next ? "MOCK" : current.type,
                  durationMinutes: next ? getAssessmentRule(next)?.durationMinutes ?? current.durationMinutes : current.durationMinutes,
                  educationLevel: next ? null : current.educationLevel,
                  grade: next ? null : current.grade,
                }));
              }}>
                <option value="">Không thuộc kỳ thi riêng</option>
                {specialExamTracks.map((track) => <option key={track.id} value={track.id}>{track.label}</option>)}
              </select>
            </label>
            {draft.specialExamTrack ? (
              <label className={label}>Tổ hợp/mã bài thi ĐGNL
                <select className={field} value={draft.specialExamVariant} onChange={(event) => setValue("specialExamVariant", event.target.value)}>
                  {(getAssessmentRule(draft.specialExamTrack)?.variants ?? []).map((variant) =>
                    <option key={variant.id} value={variant.id}>{variant.label}</option>)}
                </select>
                <span className="text-xs font-medium text-blue-700">
                  {getAssessmentRule(draft.specialExamTrack)?.durationMinutes} phút ·
                  {getAssessmentRule(draft.specialExamTrack)?.scoreMode === "IRT" ? " điểm thô không phải điểm IRT chính thức" : " số câu và trọng số phải đúng cấu trúc"}
                </span>
              </label>
            ) : null}
            {draft.specialExamTrack && !editing ? (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 sm:col-span-2">
                <p className="text-sm font-bold text-blue-950">Đề {draft.specialExamTrack}: hãy dùng chức năng nhập đề chuyên dụng</p>
                <p className="mt-1 text-xs leading-5 text-blue-900">Trang tạo đề thường chỉ hỗ trợ trắc nghiệm A–D. Đề HSA có câu điền số phải nhập bằng công cụ kỳ thi riêng để giữ đúng đáp án, hình ảnh và cấu trúc.</p>
                <Link href="/admin/dgnl-import" className="mt-3 inline-flex rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800">Mở trang nhập đề HSA / TSA / ĐGNL</Link>
              </div>
            ) : null}
            <label className={label}>Loại đề
              <select className={field} value={draft.contentMode} onChange={(e) => {
                const next = e.target.value as ExamContentMode;
                setDraft((current) => ({ ...current, contentMode: next, type: typeForContentMode(next, current.type) }));
              }}>
                {EXAM_CONTENT_MODES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className={label}>Quyền truy cập
              <select className={field} value={draft.accessLevel} onChange={(e) => setValue("accessLevel", e.target.value as Access)}>
                <option value="FREE">Miễn phí</option><option value="PRO">VIP</option>
              </select>
            </label>
            <label className={label}>Thời gian (phút)
              <input className={field} type="number" min={1} max={600} required value={draft.durationMinutes} onChange={(e) => setValue("durationMinutes", Number(e.target.value))} />
            </label>
            <label className={label}>Năm
              <input className={field} type="number" min={2000} max={2200} required value={draft.year} onChange={(e) => setValue("year", Number(e.target.value))} />
            </label>
            <label className={label}>Điểm mục tiêu (tùy chọn)
              <input className={field} type="number" min={0} step="0.1" value={draft.targetScore} onChange={(e) => setValue("targetScore", e.target.value)} placeholder="VD: 8" />
            </label>
          </div>
          {editing ? (
            <details className="rounded-xl border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-bold text-slate-600">Mã đề và đường dẫn (nâng cao)</summary>
              <p className="my-2 text-xs text-amber-700">Thay mã/đường dẫn có thể làm liên kết cũ không còn hoạt động.</p>
              <div className="grid gap-3">
                <label className={label}>Mã đề<input className={field} value={draft.code} maxLength={100} onChange={(e) => setValue("code", e.target.value)} /></label>
                <label className={label}>Đường dẫn (slug)<input className={field} value={draft.slug} maxLength={200} onChange={(e) => setValue("slug", e.target.value)} /></label>
              </div>
            </details>
          ) : null}
          {!editing && !draft.specialExamTrack ? (
            <div className="rounded-xl border border-dashed border-orange-300 bg-orange-50/40 p-4">
              <label htmlFor="admin-exam-upload" className="flex cursor-pointer items-center gap-2 text-sm font-black text-orange-700">
                <UploadCloud className="h-5 w-5" /> Tải file câu hỏi (không bắt buộc)
              </label>
              <input id="admin-exam-upload" type="file" accept=".txt,.csv,.tsv,.xlsx" className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-500 file:px-3 file:py-2 file:font-bold file:text-white" onChange={(event) => { void uploadQuestions(event.target.files?.[0]); event.target.value = ""; }} />
              <p className="mt-2 text-xs text-slate-500">TXT, CSV, TSV, XLSX · tối đa 5 MB</p>
              <button type="button" onClick={() => void downloadReadingTemplate()} className="mt-2 inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700">
                <UploadCloud className="h-4 w-4" /> Tải mẫu Excel bài đọc
              </button>
              {selectedFileName ? <p className="mt-2 text-xs font-bold text-slate-700">{selectedFileName} · {parsingFile ? "Đang đọc..." : fileQuestions ? `${fileQuestions.length} câu hợp lệ` : "Chưa nhập thành công"}</p> : null}
              {fileQuestions?.length ? (
                <div className="mt-3 rounded-lg bg-white p-3 text-xs text-slate-700">
                  <p className="font-black">Xem nhanh câu đầu: {fileQuestions[0].prompt}</p>
                  <p className="mt-1">Đáp án: {String.fromCharCode(65 + fileQuestions[0].correctIndex)}</p>
                   {fileQuestions.some((question) => question.passage) ? <p className="mt-1 font-bold text-blue-700">Có ngữ liệu / bài đọc chung trong file.</p> : null}
                  <button type="button" onClick={() => { setFileQuestions(null); setSelectedFileName(""); }} className="mt-2 font-bold text-red-600">Bỏ file đã chọn</button>
                </div>
              ) : null}
            </div>
          ) : null}
          <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-700">
            <input type="checkbox" className="mt-1" checked={draft.isPublished} onChange={(e) => setValue("isPublished", e.target.checked)} />
            <span>Xuất bản cho học viên <span className="block text-xs font-normal text-slate-500">Bỏ chọn để ẩn đề.</span></span>
          </label>
          {!editing && draft.specialExamTrack ? (
            <Link href="/admin/dgnl-import" className="flex min-h-12 items-center justify-center rounded-xl bg-blue-700 px-5 py-3 text-sm font-black text-white hover:bg-blue-800">
              Nhập đề {draft.specialExamTrack} đúng cấu trúc
            </Link>
          ) : (
            <button type="submit" disabled={busy || parsingFile} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-black text-white hover:bg-orange-600 disabled:opacity-50">
              <Plus className="h-4 w-4" /> {busy ? "Đang xử lý..." : editing ? "Lưu thay đổi" : "Tạo đề thi"}
            </button>
          )}
        </form>
        {message ? <p role="status" className="mt-4 rounded-xl bg-orange-50 p-3 text-sm font-bold leading-6 text-orange-900">{message}</p> : null}
      </section>
      <section className="min-w-0 rounded-[1.75rem] border border-orange-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-black text-slate-950">Đề thi đã tải ({total})</h2>
          <button aria-label="Tải lại danh sách đề" type="button" onClick={() => void load()} className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"><RefreshCw className="h-5 w-5" /></button>
        </div>
        <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(search.trim()); }}>
          <input aria-label="Tìm tên hoặc mã đề" className={field} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm tên hoặc mã đề..." />
          <button type="submit" className="rounded-xl bg-slate-900 px-4 text-white" aria-label="Tìm đề"><Search className="h-4 w-4" /></button>
        </form>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className={label}>Cấp học
            <select className={field} value={level} onChange={(e) => { setLevel(e.target.value); setGradeFilter(""); setPage(1); }}>
              <option value="">Tất cả cấp học</option>
              {Object.entries(levelName).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
            </select>
          </label>
          <label className={label}>Lớp
            <select className={field} value={gradeFilter} disabled={!level} onChange={(e) => { setGradeFilter(e.target.value); setPage(1); }}>
              <option value="">Tất cả lớp</option>
              {gradesForExamLevel(level).map((grade) => <option key={grade} value={grade}>{grade}</option>)}
            </select>
          </label>
          <label className={label}>Loại đề
            <select className={field} value={modeFilter} onChange={(e) => { setModeFilter(e.target.value); setPage(1); }}>
              <option value="">Tất cả loại đề</option>
              {EXAM_CONTENT_MODES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className={label}>Môn học
            <select className={field} value={subjectFilter} onChange={(e) => { setSubjectFilter(e.target.value); setPage(1); }}>
              <option value="">Tất cả môn</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-5 space-y-3">
          {items.map((exam) => (
            <article key={exam.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="break-words font-black text-slate-950">{exam.title}</h3>
                  <p className="mt-1 text-xs font-semibold text-slate-500">{exam.subject?.name ?? "Chưa rõ môn"} · {exam.specialExamTrack ? `Kỳ thi ${getSpecialExamTrack(exam.specialExamTrack)?.label ?? exam.specialExamTrack}` : exam.educationLevel ? levelName[exam.educationLevel] : "Chưa phân loại"} · {exam.grade ?? "Chưa chọn lớp"} · {exam.contentMode === "EXAM" ? "Theo kỳ thi" : "Theo chuyên đề"} · {exam.durationMinutes} phút</p>
                  <p className="mt-1 text-xs font-semibold text-slate-500">{exam._count.questions} câu · {exam._count.attempts} lượt làm · {exam.ownerId ? "Do người dùng tạo" : "Đề hệ thống"}</p>
                  <label className="mt-3 flex max-w-xs items-center gap-2 text-xs font-bold text-slate-700">
                    <span className="shrink-0">Phân loại:</span>
                    <select aria-label={"Phân loại " + exam.title} className={field} value={exam.contentMode} disabled={busy} onChange={(event) => void updateContentMode(exam, event.target.value as ExamContentMode)}>
                      {EXAM_CONTENT_MODES.map((mode) => <option value={mode.value} key={mode.value} disabled={Boolean(exam.specialExamTrack) && mode.value === "TOPIC"}>{mode.label}</option>)}
                    </select>
                  </label>
                  {exam.educationLevel && !exam.specialExamTrack ? (
                    <label className="mt-3 flex max-w-xs items-center gap-2 text-xs font-bold text-slate-700">
                      <span className="shrink-0">Đổi lớp:</span>
                      <select aria-label={"Đổi lớp cho " + exam.title} className={field} value={exam.grade ?? ""} disabled={busy} onChange={(e) => void updateGrade(exam, e.target.value || null)}>
                        <option value="">Chưa chọn lớp</option>
                        {gradesForExamLevel(exam.educationLevel).map((grade) => <option key={grade} value={grade}>{grade}</option>)}
                      </select>
                    </label>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className={"rounded-full px-2.5 py-1 text-xs font-bold " + (exam.isPublished ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700")}>{exam.isPublished ? "Đang hiển thị" : "Đã ẩn"}</span>
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">{exam.accessLevel === "PRO" ? "VIP" : "Miễn phí"}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {exam.specialExamTrack || exam.family === "DGNL" ? (
                    <button type="button" disabled={busy} onClick={() => void togglePublication(exam)}
                      aria-label={(exam.isPublished ? "Ẩn đề " : "Đăng đề ") + exam.title}
                      className={"inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-black disabled:opacity-50 " + (exam.isPublished ? "bg-amber-50 text-amber-800 hover:bg-amber-100" : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200")}>
                      {exam.isPublished ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      {exam.isPublished ? "Ẩn đề" : "Đăng đề"}
                    </button>
                  ) : null}
                  <Link href={"/admin/questions?examId=" + encodeURIComponent(exam.id)}
                    className="inline-flex items-center gap-1 rounded-xl bg-orange-50 px-3 py-2 text-xs font-black text-orange-700 hover:bg-orange-100">
                    <BookOpenCheck className="h-4 w-4" /> Xem / sửa câu hỏi
                  </Link>
                  <button type="button" onClick={() => edit(exam)} disabled={busy} className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-black text-blue-700 shadow-sm hover:bg-blue-50"><Pencil className="h-4 w-4" /> Sửa</button>
                  <button type="button" onClick={() => void remove(exam)} disabled={busy} className="inline-flex items-center gap-1 rounded-xl bg-red-50 px-3 py-2 text-xs font-black text-red-700 hover:bg-red-100"><Trash2 className="h-4 w-4" /> Xóa</button>
                </div>
              </div>
            </article>
          ))}
          {!items.length ? <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">Chưa tìm thấy đề thi.</p> : null}
        </div>
        <div className="mt-5 flex items-center justify-between gap-3">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-40">Trang trước</button>
          <span className="text-sm font-bold text-slate-600">Trang {page}/{pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-xl border px-3 py-2 text-sm font-bold disabled:opacity-40">Trang sau</button>
        </div>
      </section>
    </div>
  );
}
