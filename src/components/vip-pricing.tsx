"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Crown, QrCode, X } from "lucide-react";
import { clsx } from "clsx";
import Link from "next/link";
import { FREE_CLASSROOM_STUDENT_LIMIT, VIP_CLASSROOM_STUDENT_LIMIT } from "@/lib/classroom-policy";
import { ReferralWidget, type ReferralOverview } from "@/components/referral-widget";

type Plan = {
  id: string;
  slug: string;
  name: string;
  description: string;
  price: number;
  interval: string;
  features: string[];
};

type VipPricingProps = {
  teacherMode: boolean;
  plans: Plan[];
  activeSubscription: { planName: string; endsAt: string } | null;
  referralOverview: ReferralOverview;
  initialReferralCode?: string;
};

function formatVnd(value: number) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

function monthsForPlan(plan: Plan) {
  if (plan.interval === "QUARTER") return 3;
  if (plan.interval === "HALF_YEAR") return 6;
  if (plan.interval === "YEAR") return 12;
  return 1;
}

function durationLabel(plan: Plan) {
  return `${monthsForPlan(plan)} tháng`;
}

function priceDigits(price: number) {
  return new Intl.NumberFormat("vi-VN").format(price);
}

// Shared learning tools are already implemented on Educhi. They are listed
// separately so users don't mistake them for exclusive, tier-gated benefits.
const learningTools = [
  "Luyện đề: xem đáp án, giải thích từng câu khi đề có lời giải",
  "Thi thử: chỉ xem đáp án và điểm sau khi nộp bài",
  "Tùy chọn thời gian luyện đề từ 15 đến 180 phút",
  "Xem điểm, câu sai và các chuyên đề cần ôn tập",
  "Làm lại đề và giữ kết quả của các lần làm trước",
  "Theo dõi lịch sử luyện tập, tích lũy EXP và xem bảng xếp hạng",
];

const studentVipBenefits = ["Làm đề không giới hạn (miễn phí 5 lượt trên mỗi tài khoản)", "Đề thi VIP đã xuất bản", "Lý thuyết và học liệu VIP nâng cao", "Tạo thêm đề cá nhân sau 2 lượt miễn phí", "Thanh toán một lần, không tự gia hạn"];
const teacherVipBenefits = [
  "Làm đề không giới hạn (miễn phí 5 lượt trên mỗi tài khoản)",
  "Mở rộng sĩ số lên " + VIP_CLASSROOM_STUDENT_LIMIT + " học sinh mỗi lớp",
  "Xuất bảng điểm từng đề ra CSV để mở bằng Excel",
  "Sử dụng công cụ lớp học, giao bài và theo dõi kết quả",
  "Thanh toán một lần, không tự gia hạn",
];
const teacherTools = [
  "Tạo lớp học và chia sẻ link mời riêng",
  "Duyệt, từ chối hoặc xóa học sinh khỏi lớp",
  "Giao đề thi đã xuất bản của mình",
  "Xem điểm từng bài nộp và thời gian làm bài",
  "Theo dõi kết quả của từng học sinh trong lớp",
  "Giữ nguyên học sinh và điểm số khi hết hạn VIP",
];
const teacherComparison = [
  ["Sĩ số mỗi lớp", String(FREE_CLASSROOM_STUDENT_LIMIT) + " học sinh", String(VIP_CLASSROOM_STUDENT_LIMIT) + " học sinh"],
  ["Tạo lớp, gửi link mời", "Có", "Có"],
  ["Duyệt và quản lý học sinh", "Có", "Có"],
  ["Giao bài và xem điểm chi tiết", "Có", "Có"],
  ["Xuất bảng điểm theo đề (CSV/Excel)", "Không", "Có"],
];
type BankTransferDetails = {
  bankName: string;
  accountNumber: string;
  accountName: string;
  amount: number;
  transferContent: string;
  qrUrl: string;
  fallbackQrUrl: string;
};

function DetailRow({ label, value, onCopy }: { label: string; value: string; onCopy: (text: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-slate-100 py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        <p className="mt-1 break-all text-sm font-extrabold text-slate-950 sm:text-base">{value}</p>
      </div>
      <button type="button" onClick={() => onCopy(value)}
        aria-label={"Sao chép " + label}
        className="shrink-0 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700 hover:bg-orange-100">
        <Copy className="mr-1 inline h-3.5 w-3.5" /> Sao chép
      </button>
    </div>
  );
}

function PlanCard({ plan, featured, referralCode, baseMonthlyPrice, teacherMode }: { plan: Plan; featured: boolean; referralCode: string; baseMonthlyPrice: number; teacherMode: boolean }) {
  const displayName = teacherMode ? "VIP Giáo viên " + durationLabel(plan) : plan.name;
  const months = monthsForPlan(plan);
  const normalPrice = baseMonthlyPrice * months;
  const savings = baseMonthlyPrice > 0 ? Math.max(0, normalPrice - plan.price) : 0;
  const savingPercent = normalPrice > 0 ? Math.round((savings / normalPrice) * 100) : 0;
  const perMonth = Math.round(plan.price / months);
  const discountLabel = featured ? "Cân bằng nhất" : months >= 6 && savings > 0 ? "Tiết kiệm nhất" : null;
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<"PENDING" | "PAID" | "FAILED" | null>(null);
  const [bankTransfer, setBankTransfer] = useState<BankTransferDetails | null>(null);
  const [qrSource, setQrSource] = useState<0 | 1 | 2>(0);
  const [appliedReferralCode, setAppliedReferralCode] = useState("");

  async function checkPayment(paymentIdToCheck: string) {
    try {
      const response = await fetch("/api/payments/status?paymentId=" +
        encodeURIComponent(paymentIdToCheck), { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json();
      setPaymentStatus(result.status);
      if (result.status === "PAID" && result.vipActivated) {
        setMessage("Thanh toán đã được xác nhận. VIP đã kích hoạt thành công!");
        setPaymentOpen(false);
        setBankTransfer(null);
        // Refresh server-rendered VIP expiration and account permissions.
        window.location.reload();
      } else if (result.status === "PAID") {
        setMessage("Đã ghi nhận thanh toán. Hãy liên hệ hỗ trợ để đối soát quyền VIP.");
      } else if (result.status === "FAILED") {
        setMessage("Yêu cầu thanh toán đã bị hủy hoặc thất bại. Hãy tạo giao dịch mới.");
      }
    } catch { /* Transient network error: keep the pending QR and retry later. */ }
  }

  // Poll only the signed-in user's own invoice. This endpoint is read-only,
  // never a user-driven VIP activation.
  useEffect(() => {
    if (!paymentId || paymentStatus !== "PENDING") return;
    const timer = window.setInterval(() => { void checkPayment(paymentId); }, 8000);
    return () => window.clearInterval(timer);
  }, [paymentId, paymentStatus]);

  async function checkout() {
    if (loading) return;
    if (bankTransfer) { setPaymentOpen(true); return; }
    if (referralCode && !/^[A-Z0-9]{6}$/.test(referralCode)) {
      setMessage("Mã giới thiệu cần đúng 6 chữ hoặc số, hoặc để trống nếu không có.");
      return;
    }
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id, ...(referralCode ? { referralCode } : {}) }),
      });
      if (response.status === 401) {
        window.location.href = "/login?callbackUrl=/vip";
        return;
      }
      const data = await response.json();
      if (!response.ok || !data.bankTransfer) {
        if (response.status === 429) {
          const retrySeconds = Number(response.headers.get("Retry-After"));
          const wait = Number.isFinite(retrySeconds) && retrySeconds > 0
            ? ` Vui lòng thử lại sau khoảng ${Math.ceil(retrySeconds / 60)} phút.`
            : " Vui lòng thử lại sau.";
          setMessage("Bạn đã tạo quá nhiều yêu cầu thanh toán." + wait);
        } else {
          setMessage(data.error ?? "Không thể tạo thông tin chuyển khoản. Vui lòng thử lại.");
        }
        return;
      }
      setBankTransfer(data.bankTransfer);
      setAppliedReferralCode(typeof data.appliedReferralCode === "string" ? data.appliedReferralCode : "");
      setPaymentId(data.payment?.id ?? null);
      setPaymentStatus("PENDING");
      setQrSource(0);
      setPaymentOpen(true);
    } catch {
      setMessage("Không thể kết nối máy chủ thanh toán. Vui lòng thử lại.");
    } finally {
      setLoading(false);
    }
  }

  async function copyValue(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Đã sao chép thông tin chuyển khoản.");
    } catch {
      setMessage("Không thể sao chép tự động. Vui lòng chọn và sao chép thủ công.");
    }
  }

  return (
    <article className={clsx("relative flex h-full flex-col overflow-hidden rounded-[1.6rem] border bg-white shadow-sm", featured ? "border-orange-400 ring-2 ring-orange-100" : "border-slate-200")}>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-black text-slate-900">{displayName}</h3>
          {discountLabel ? <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-3 py-1 text-[11px] font-black text-orange-700"><Crown className="h-3.5 w-3.5" /> {discountLabel}</span> : null}
        </div>
        <p className="mt-3 flex flex-wrap items-baseline gap-2">
          <span className="text-4xl font-black tracking-tight text-slate-950">{priceDigits(plan.price)}</span>
          <span className="text-xl font-black text-slate-950">đ</span>
          <span className="text-sm font-semibold text-slate-500">/ {durationLabel(plan)}</span>
        </p>
        <p className="mt-2 text-sm font-semibold text-slate-600">
          Chỉ <span className="font-black text-orange-700">{priceDigits(perMonth)}đ/tháng</span>
        </p>
        {savings > 0 ? (
          <div className="mt-3 rounded-xl bg-orange-50 px-3 py-3 text-sm">
            <p className="text-slate-600">Mua lẻ {months} tháng: <span className="font-semibold line-through decoration-slate-500">{priceDigits(normalPrice)}đ</span></p>
            <p className="mt-1 font-extrabold text-orange-700">Tiết kiệm {priceDigits(savings)}đ · Giảm khoảng {savingPercent}%</p>
          </div>
        ) : (
          <p className="mt-3 text-xs font-semibold text-slate-500">Gói 1 tháng · Mốc giá để so sánh</p>
        )}
        <div className="my-5 h-px bg-slate-100" />
        <div className="flex-1 space-y-3">
          {(teacherMode ? teacherVipBenefits : studentVipBenefits).map((benefit) => (
            <p key={benefit} className="flex gap-2.5 text-sm font-semibold leading-6 text-slate-700"><Check className="mt-1 h-4 w-4 shrink-0 text-orange-600" /><span>{benefit}</span></p>
          ))}
        </div>
        <button type="button" onClick={() => void checkout()} disabled={loading}
          className={clsx("mt-6 w-full rounded-xl px-5 py-3.5 text-sm font-black transition disabled:opacity-60", featured ? "bg-orange-500 text-white hover:bg-orange-600" : "bg-slate-950 text-white hover:bg-orange-500")}>
          {loading ? "Đang tạo mã chuyển khoản..." : bankTransfer ? "Xem lại mã QR" : "Đăng ký ngay"}
        </button>
        {bankTransfer ? (
          <p className="mt-3 text-xs font-semibold leading-5 text-slate-600">
            Chuyển khoản {formatVnd(bankTransfer.amount)} đến {bankTransfer.bankName} • {bankTransfer.accountNumber}.
            <button type="button" onClick={() => setPaymentOpen(true)} className="ml-1 text-orange-700 underline">
              Xem mã QR và nội dung
            </button>
          </p>
        ) : null}
        {message ? <p role="status" className="mt-3 text-xs font-semibold leading-5 text-slate-600">{message}</p> : null}
      </div>

      {paymentOpen && bankTransfer ? (
        <div className="fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setPaymentOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-label="Thông tin chuyển khoản VIP Educhi"
            className="my-auto max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-[1.7rem] bg-white p-4 shadow-2xl sm:rounded-[2rem] sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.2em] text-orange-600">Chuyển khoản VIP Educhi</p>
                <h3 className="mt-1 text-2xl font-black text-slate-950">Thông tin thanh toán</h3>
                <p className="mt-1 text-sm font-semibold text-slate-500">{displayName} · {formatVnd(bankTransfer.amount)}</p>
                <p className="mt-1 text-xs font-semibold text-slate-500">Mã giới thiệu trên đơn: {appliedReferralCode || "Không sử dụng"}</p>
              </div>
              <button type="button" onClick={() => setPaymentOpen(false)}
                aria-label="Đóng thông tin chuyển khoản"
                className="shrink-0 rounded-full p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
              <div className="flex flex-col items-center justify-center rounded-2xl border border-orange-100 bg-orange-50/60 p-4 text-center">
                <p className="mb-3 flex items-center gap-2 text-sm font-black text-slate-900">
                  <QrCode className="h-5 w-5 text-orange-600" /> Quét mã VietQR
                </p>
                {qrSource === 2 ? (
                  <div role="status" className="rounded-xl border bg-white p-4 text-sm text-slate-600">
                    <p>Không tải được ảnh QR. Bạn có thể chuyển khoản bằng thông tin bên cạnh.</p>
                    <a href={bankTransfer.qrUrl} target="_blank" rel="noopener noreferrer"
                      className="mt-3 inline-block font-bold text-orange-700 underline">
                      Thử mở mã QR trong tab mới
                    </a>
                  </div>
                ) : (
                  <img
                    src={qrSource === 0 ? bankTransfer.qrUrl : bankTransfer.fallbackQrUrl}
                    alt={"Mã VietQR nhận " + formatVnd(bankTransfer.amount)}
                    width={270} height={320} referrerPolicy="no-referrer"
                    onError={() => setQrSource((current) => current === 0 ? 1 : 2)}
                    className="h-auto max-h-[300px] w-full max-w-[254px] rounded-xl bg-white object-contain"
                  />
                )}
                <p className="mt-3 text-xs font-semibold text-slate-600">
                  Mở ứng dụng ngân hàng để quét và kiểm tra tên người nhận.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 px-4 py-1 sm:px-5">
                <DetailRow label="Ngân hàng" value={bankTransfer.bankName} onCopy={(value) => void copyValue(value)} />
                <DetailRow label="Số tài khoản" value={bankTransfer.accountNumber} onCopy={(value) => void copyValue(value)} />
                <DetailRow label="Tên chủ tài khoản" value={bankTransfer.accountName} onCopy={(value) => void copyValue(value)} />
                <DetailRow label="Số tiền" value={formatVnd(bankTransfer.amount)} onCopy={() => void copyValue(String(bankTransfer.amount))} />
                <DetailRow label="Nội dung chuyển khoản (giữ nguyên)" value={bankTransfer.transferContent} onCopy={(value) => void copyValue(value)} />
              </div>
            </div>
            <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-semibold leading-6 text-amber-950">
              Vui lòng chuyển đúng số tiền và giữ nguyên nội dung chuyển khoản.
              Chỉ thanh toán khi tên người nhận trong ứng dụng ngân hàng khớp với thông tin đã xác minh.
              Gói VIP chỉ kích hoạt sau khi hệ thống đối soát nhận được tiền, không phải sau khi bấm nút.
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-100 bg-orange-50 px-4 py-3">
              <p role="status" className="text-sm font-semibold text-orange-800">
                {paymentStatus === "PENDING" ? "Đang chờ SePay xác nhận tiền vào — hệ thống sẽ tự cấp VIP khi giao dịch khớp." :
                 paymentStatus === "PAID" ? "Đã nhận giao dịch; đang kiểm tra quyền VIP." :
                 paymentStatus === "FAILED" ? "Thanh toán chưa thành công." : "Kiểm tra trạng thái thanh toán."}
              </p>
              {paymentId ? <button type="button" onClick={() => void checkPayment(paymentId)}
                className="rounded-xl bg-white px-3 py-2 text-xs font-black text-orange-700 shadow-sm">
                Kiểm tra thanh toán
              </button> : null}
            </div>
            {message ? <p role="status" className="mt-3 text-sm font-semibold text-slate-600">{message}</p> : null}
            <button type="button" onClick={() => setPaymentOpen(false)}
              className="mt-4 w-full rounded-2xl bg-orange-500 px-4 py-3 font-black text-white hover:bg-orange-600">
              Đã hiểu — Đóng
            </button>
          </section>
        </div>
      ) : null}
    </article>
  );
}

export function VipPricing({ plans, activeSubscription, referralOverview, teacherMode, initialReferralCode = "" }: VipPricingProps) {
  const [referralCode, setReferralCode] = useState(/^[A-Z0-9]{6}$/.test(initialReferralCode.toUpperCase()) ? initialReferralCode.toUpperCase() : "");
  // All plans unlock the same VIP content. Highlight the balanced three-month option.
  const featured = plans.find((plan) => plan.interval === "QUARTER")?.id;
  const baseMonthlyPrice = plans.find((plan) => plan.interval === "MONTH")?.price ?? 0;

  return (
    <main className="min-h-screen bg-[#fffdf7] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1180px]">
        <section className="rounded-[1.75rem] bg-gradient-to-r from-orange-500 to-amber-500 px-6 py-6 text-white sm:px-8">
          <p className="text-xs font-black uppercase tracking-widest text-orange-100">{teacherMode ? "Educhi VIP · Giáo viên" : "Educhi VIP · Học sinh"}</p>
          <div className="mt-2 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-black sm:text-3xl">{teacherMode ? "Quản lý lớp học hiệu quả hơn với VIP Giáo viên" : "Mở khóa thêm đề thi và học liệu nâng cao"}</h1>
              <p className="mt-2 max-w-2xl text-sm font-medium leading-6 text-orange-50">{teacherMode ? "Mở rộng lớp học từ 5 lên 500 học sinh, xuất bảng điểm và quản lý kết quả giảng dạy. Các gói VIP khác nhau về giá và thời hạn." : "Mọi gói hiện có cùng quyền truy cập VIP, khác nhau ở mức giá và thời hạn sử dụng."}</p>
            </div>
            {activeSubscription ? <p className="shrink-0 rounded-xl bg-white/15 px-4 py-3 text-sm font-semibold">Đang dùng {teacherMode ? "VIP Giáo viên" : activeSubscription.planName}<span className="block text-xs">Đến {new Date(activeSubscription.endsAt).toLocaleDateString("vi-VN")}</span></p> : null}
          </div>
        </section>

        {teacherMode ? <section aria-labelledby="teacher-vip-comparison" className="mt-5 rounded-2xl border border-orange-100 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="teacher-vip-comparison" className="text-xl font-black text-slate-950">So sánh quyền lợi giáo viên</h2><Link href="/teacher?tab=classes" className="text-sm font-bold text-orange-700">Về lớp học →</Link></div>
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[310px] table-fixed text-left text-sm"><thead className="bg-orange-50"><tr><th className="w-1/2 p-3">Tính năng</th><th className="w-1/4 p-2 text-center">Miễn phí</th><th className="w-1/4 p-2 text-center text-orange-700">VIP</th></tr></thead><tbody>{teacherComparison.map(([label, free, vip]) => <tr key={label} className="border-b border-slate-100"><th scope="row" className="break-words p-3 font-medium">{label}</th><td className="p-2 text-center text-slate-600">{free}</td><td className="p-2 text-center font-bold text-orange-700">{vip}</td></tr>)}</tbody></table></div>
          <p className="mt-3 text-xs leading-5 text-slate-500">Giới hạn 500 học sinh là giới hạn kỹ thuật mỗi lớp. VIP hết hạn không xóa dữ liệu lớp; muốn duyệt thêm khi đã có 5 học sinh hoặc xuất bảng điểm cần gia hạn.</p>
        </section> : null}
        <section aria-labelledby="optional-referral-title" className="mt-5 flex flex-col gap-3 rounded-2xl border border-orange-100 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <label id="optional-referral-title" htmlFor="vip-referral-code" className="text-sm font-black text-slate-900">Có mã giới thiệu?</label>
            <p className="mt-1 text-xs leading-5 text-slate-600">Không bắt buộc. Người giới thiệu nhận thưởng 10% khi đơn đủ điều kiện.</p>
          </div>
          <input id="vip-referral-code" aria-label="Mã giới thiệu không bắt buộc" type="text" maxLength={6} autoComplete="off" autoCapitalize="characters"
            value={referralCode}
            onChange={(event) => setReferralCode(event.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
            placeholder="Mã 6 ký tự (nếu có)"
            className="h-11 w-full rounded-xl border border-orange-200 bg-orange-50/40 px-4 text-sm font-bold uppercase tracking-wide text-slate-950 focus:border-orange-500 focus:outline-none sm:w-64"
          />
        </section>
        <div className="mt-7 mb-4">
          <h2 className="text-xl font-black text-slate-950 sm:text-2xl">{teacherMode ? "Chọn gói VIP Giáo viên" : "Chọn gói VIP phù hợp"}</h2>
          <p className="mt-1 text-sm text-slate-600">So sánh với gói 1 tháng làm mốc: mua gói dài hơn để tiết kiệm hơn. Không tự động gia hạn.</p>
        </div>
        <section className="grid items-stretch gap-4 lg:grid-cols-3">
          {plans.map((plan) => <PlanCard key={plan.id} plan={plan} featured={plan.id === featured} referralCode={referralCode} baseMonthlyPrice={baseMonthlyPrice} teacherMode={teacherMode} />)}
          {!plans.length ? (
            <div className="rounded-[2rem] border border-orange-100 bg-white p-10 text-center text-sm font-semibold text-slate-500 lg:col-span-3">
              Chưa có gói VIP. Admin có thể tạo gói mới trong mục Gói thành viên.
            </div>
          ) : null}
        </section>
        {!teacherMode && <section className="mt-5 rounded-2xl border border-orange-100 bg-white px-5 py-4 text-sm leading-7 text-slate-700 sm:px-6">
          <p>Các bạn học sinh, sinh viên muốn trải nghiệm Educhi VIP, hãy nhắn tin cho chúng mình qua <a href="https://www.facebook.com/share/1CMtkG68uL/" target="_blank" rel="noopener noreferrer" className="font-bold text-blue-600 underline hover:text-blue-800">FB</a> nhé! Sự tiến bộ của các bạn trong học tập chính là thành tựu ý nghĩa nhất của chúng mình.</p>
        </section>}
        <section aria-labelledby="learning-benefits-title" className="mt-7 rounded-[1.75rem] border border-orange-100 bg-white p-5 sm:p-7">
          <h2 id="learning-benefits-title" className="text-xl font-black text-slate-950">{teacherMode ? "Công cụ giảng dạy có trên Educhi" : "Công cụ học tập có trên Educhi"}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">{teacherMode ? "Các chức năng quản lý lớp cơ bản có ở cả gói miễn phí. VIP tăng sĩ số và mở khóa xuất bảng điểm." : "Các công cụ dưới đây dùng được trong 5 lượt làm đề miễn phí. VIP mở khóa lượt làm đề không giới hạn và nội dung nâng cao."}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(teacherMode ? teacherTools : learningTools).map((tool) => <p key={tool} className="flex gap-2.5 text-sm font-medium leading-6 text-slate-700"><Check className="mt-1 h-4 w-4 shrink-0 text-orange-600" /><span>{tool}</span></p>)}
          </div>
        </section>
        <ReferralWidget overview={referralOverview} />
      </div>
    </main>
  );
}
