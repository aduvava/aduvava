"use client";

import { useState } from "react";
import { safePostLoginPath } from "@/lib/onboarding";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { SCHOOL_GRADES, VIETNAM_PROVINCES } from "@/data/profile-options";

export function RegisterForm() {
  const [message, setMessage] = useState<string | null>(null);
  const [existingAccount, setExistingAccount] = useState(false);
  const params = useSearchParams();
  const teacher = !params.has("ref") && params.get("role") === "teacher";
  const role = "STUDENT" as const;

  async function submit(formData: FormData) {
    const payload = {
      name: formData.get("name"),
      email: formData.get("email"),
      password: formData.get("password"),
      grade: teacher ? undefined : formData.get("grade"),
      province: formData.get("province"),
      role
    };
    setExistingAccount(false);
    setMessage("Đang tạo tài khoản...");
    const response = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    if (!response.ok) {
      if (response.status === 409) {
        setExistingAccount(true);
        setMessage("Email này đã có tài khoản Educhi. Hãy đăng nhập tài khoản cũ thay vì đăng ký lại; toàn bộ dữ liệu của bạn vẫn được giữ.");
      } else {
        setMessage("Không tạo được tài khoản. Vui lòng kiểm tra thông tin và thử lại.");
      }
      return;
    }
    await signIn("credentials", { email: payload.email, password: payload.password, role, redirect: false });
    window.location.assign("/auth/select-role?role=" + (teacher ? "teacher" : "student") + "&callbackUrl=" + encodeURIComponent(safePostLoginPath(params.get("callbackUrl"), teacher ? "/teacher" : "/dashboard")));
  }

  return (
    <form action={submit} className="grid gap-4">
      <input name="name" required placeholder="Họ tên" className="rounded-2xl border border-ink/10 bg-white px-4 py-3 outline-none focus:border-moss" />
      <input name="email" type="email" required placeholder="Email" className="rounded-2xl border border-ink/10 bg-white px-4 py-3 outline-none focus:border-moss" />
      <input name="password" type="password" required minLength={8} placeholder="Mật khẩu (ít nhất 8 ký tự)" className="rounded-2xl border border-ink/10 bg-white px-4 py-3 outline-none focus:border-moss" />
      <div className="grid gap-3 md:grid-cols-2">
        {!teacher ? <select name="grade" required defaultValue="" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100">
          <option value="" disabled>Chọn lớp</option>
          {SCHOOL_GRADES.map((grade) => <option key={grade} value={grade}>Lớp {grade}</option>)}
        </select> : null}
        <select name="province" required defaultValue="" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100">
          <option value="" disabled>Chọn tỉnh/thành</option>
          {VIETNAM_PROVINCES.map((province) => <option key={province} value={province}>{province}</option>)}
        </select>
      </div>
      <p className="text-xs leading-6 text-slate-600">Trước khi đăng ký, vui lòng xem <Link href="/chinh-sach/dieu-khoan" className="font-bold text-orange-700 underline">Điều khoản sử dụng</Link> và <Link href="/chinh-sach/bao-mat" className="font-bold text-orange-700 underline">Chính sách bảo mật</Link>.</p>
      <button className="min-h-12 w-full rounded-full px-5 py-3 font-extrabold text-white shadow-md transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2" style={{ backgroundColor: "#f97316", color: "#ffffff", visibility: "visible", opacity: 1 }} type="submit">TẠO TÀI KHOẢN</button>
      {message ? <p role="status" className="text-sm font-semibold text-ink/65">{message}</p> : null}
      {existingAccount ? (
        <Link href={(teacher ? "/login?role=teacher" : "/login?role=student") + "&callbackUrl=" + encodeURIComponent(safePostLoginPath(params.get("callbackUrl"), teacher ? "/teacher" : "/dashboard"))} className="rounded-xl bg-orange-50 px-4 py-3 text-center text-sm font-bold text-orange-700 underline">
          Đăng nhập tài khoản Educhi đã có
        </Link>
      ) : null}
    </form>
  );
}
