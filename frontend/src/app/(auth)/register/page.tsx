"use client";

import { useState, useEffect, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { registerUser } from "@/lib/auth";
import { api } from "@/lib/api";
import { AuthPrimaryButton } from "@/components/login/AuthPrimaryButton";
import { AuthSelect } from "@/components/login/AuthSelect";
import { lblStyle, fieldStyle } from "@/components/login/authStyles";
import Link from "next/link";

interface CompanyOption { id: string; name: string; }
interface DepartmentOption { id: string; name: string; }

const CARD_STYLE: CSSProperties = {
  position: "relative",
  zIndex: 2,
  width: "min(620px,94vw)",
  padding: "34px 36px 30px",
  borderRadius: "26px",
  background: "var(--card)",
  border: "1px solid var(--glass-hi)",
  boxShadow: "var(--shadow-lg)",
  color: "var(--text)",
  animation: "floatUp .55s .06s cubic-bezier(.2,.8,.2,1) both",
};

const req = <span style={{ color: "var(--rose)" }}>*</span>;

export default function RegisterPage() {
  const { isAuthenticated, refreshUser } = useAuth();
  const router = useRouter();

  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    confirmPassword: "",
    companyId: "",
    departmentId: "",
    position: "",
    phoneNumber: "",
    computerNumber: "",
  });

  useEffect(() => {
    api.get<CompanyOption[]>("/companies").then((res) => {
      if (res.success && res.data) setCompanies(res.data);
    });
    api.get<DepartmentOption[]>("/departments").then((res) => {
      if (res.success && res.data) setDepartments(res.data);
    });
  }, []);

  useEffect(() => {
    if (isAuthenticated) router.push("/dashboard");
  }, [isAuthenticated, router]);

  const set = (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async () => {
    setError("");
    if (form.password !== form.confirmPassword) {
      setError("Нууц үг таарахгүй байна");
      return;
    }
    if (form.password.length < 6) {
      setError("Нууц үг хамгийн багадаа 6 тэмдэгт байх ёстой");
      return;
    }
    if (!form.companyId) {
      setError("Компани сонгоно уу");
      return;
    }

    setLoading(true);
    const res = await registerUser({
      email: form.email,
      password: form.password,
      fullName: form.fullName,
      companyId: form.companyId,
      departmentId: form.departmentId || undefined,
      position: form.position || undefined,
      phoneNumber: form.phoneNumber || undefined,
      computerNumber: form.computerNumber || undefined,
    });

    if (res.success) {
      await refreshUser();
      router.push("/tickets/create");
    } else {
      setError(res.message || res.errors?.[0] || "Бүртгэл амжилтгүй");
    }
    setLoading(false);
  };

  return (
    <div style={CARD_STYLE}>
      <div style={{ textAlign: "center", marginBottom: "20px" }}>
        <h2 style={{ margin: "0 0 4px", fontSize: "22px", fontWeight: 800, letterSpacing: "-.5px" }}>
          Бүртгүүлэх
        </h2>
        <p style={{ margin: 0, fontSize: "13px", color: "var(--text2)" }}>
          Шинэ хэрэглэгчийн бүртгэл
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        style={{ display: "flex", flexDirection: "column", gap: "12px" }}
      >
        <div>
          <label style={lblStyle}>Овог нэр {req}</label>
          <input value={form.fullName} onChange={set("fullName")} placeholder="Бат-Эрдэнэ Болд" style={fieldStyle} required />
        </div>
        <div>
          <label style={lblStyle}>Имэйл {req}</label>
          <input value={form.email} onChange={set("email")} type="email" placeholder="email@company.mn" style={fieldStyle} required />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <div>
            <label style={lblStyle}>Нууц үг {req}</label>
            <input value={form.password} onChange={set("password")} type="password" placeholder="••••••••" style={fieldStyle} required />
          </div>
          <div>
            <label style={lblStyle}>Давтах {req}</label>
            <input value={form.confirmPassword} onChange={set("confirmPassword")} type="password" placeholder="••••••••" style={fieldStyle} required />
          </div>
        </div>

        <div>
          <label style={lblStyle}>Компани {req}</label>
          <AuthSelect
            value={form.companyId}
            onChange={(v) => setForm((f) => ({ ...f, companyId: v }))}
            options={companies.map((c) => ({ value: c.id, label: c.name }))}
            placeholder="Компани сонгох..."
          />
        </div>

        <div>
          <label style={lblStyle}>Хэлтэс</label>
          <AuthSelect
            value={form.departmentId}
            onChange={(v) => setForm((f) => ({ ...f, departmentId: v }))}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
            placeholder="Хэлтэс сонгох..."
          />
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <div>
            <label style={lblStyle}>Утас</label>
            <input value={form.phoneNumber} onChange={set("phoneNumber")} placeholder="+976 ..." style={fieldStyle} />
          </div>
          <div>
            <label style={lblStyle}>Компьютер №</label>
            <input value={form.computerNumber} onChange={set("computerNumber")} placeholder="PC-001" style={fieldStyle} />
          </div>
        </div>

        {error && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "9px 12px",
              borderRadius: "11px",
              background: "color-mix(in srgb,var(--rose) 11%,transparent)",
              border: "1px solid color-mix(in srgb,var(--rose) 25%,transparent)",
            }}
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--rose)" }} strokeWidth={2.2} />
            <span style={{ fontSize: "12.5px", color: "var(--rose)", fontWeight: 600 }}>{error}</span>
          </div>
        )}

        <AuthPrimaryButton type="submit" loading={loading}>
          Бүртгүүлэх
        </AuthPrimaryButton>
      </form>

      <p style={{ textAlign: "center", fontSize: "13px", color: "var(--text2)", margin: "16px 0 0" }}>
        Бүртгэлтэй юу?{" "}
        <Link href="/login" style={{ color: "var(--primary2)", fontWeight: 600 }} className="hover:underline">
          Нэвтрэх
        </Link>
      </p>
    </div>
  );
}
