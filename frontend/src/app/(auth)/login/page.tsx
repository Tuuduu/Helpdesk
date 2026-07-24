"use client";

import { useState, useEffect, type ReactNode, type CSSProperties } from "react";
import { Mail, Lock, AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { getDefaultPathForRole } from "@/lib/utils";
import { LoginContacts } from "@/components/login/LoginContacts";
import { LoginAnnouncements } from "@/components/login/LoginAnnouncements";
import { AuthPrimaryButton } from "@/components/login/AuthPrimaryButton";
import { AuthSelect } from "@/components/login/AuthSelect";
import {
  lblStyle,
  fieldStyle,
  areaStyle,
  seg,
} from "@/components/login/authStyles";
import Link from "next/link";
import toast from "react-hot-toast";
import type { PublicAnnouncement } from "@/types/announcement";

interface CompanyOption { id: string; name: string; }
interface CallTypeOption { value: string; label: string; defaultPriority: string; }
interface PublicTicketResponse { ticketNumber: string; title: string; companyName: string; status: string; }

type Tab = "login" | "ticket";

const CARD_STYLE: CSSProperties = {
  position: "relative",
  zIndex: 2,
  padding: "34px 36px 30px",
  borderRadius: "26px",
  background: "var(--card)",
  border: "1px solid var(--glass-hi)",
  boxShadow: "var(--shadow-lg)",
  color: "var(--text)",
  animation: "floatUp .55s .06s cubic-bezier(.2,.8,.2,1) both",
  // Таб солиход өргөн жигд шилжинэ (нэвтрэх нарийвтар, тикет өргөн)
  transition: "width .4s cubic-bezier(.2,.8,.2,1)",
};

const errorBoxStyle: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "9px 12px",
  borderRadius: "11px",
  background: "color-mix(in srgb,var(--rose) 11%,transparent)",
  border: "1px solid color-mix(in srgb,var(--rose) 25%,transparent)",
};

export default function LoginPage() {
  const { login, isAuthenticated, role } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("login");
  const [announcements, setAnnouncements] = useState<PublicAnnouncement[]>([]);

  useEffect(() => {
    if (isAuthenticated && role) {
      window.location.href = getDefaultPathForRole(role);
    }
  }, [isAuthenticated, role]);

  useEffect(() => {
    api.get<PublicAnnouncement[]>("/public/announcements").then((res) => {
      if (res.success && res.data) setAnnouncements(res.data);
    });
  }, []);

  if (isAuthenticated) return null;

  return (
    <>
      {/* ── Form card ── */}
      <div
        style={{
          ...CARD_STYLE,
          width: activeTab === "ticket" ? "min(620px,94vw)" : "min(500px,94vw)",
        }}
      >
        {/* Tabs */}
        <div
          style={{
            display: "flex",
            gap: "4px",
            padding: "4px",
            borderRadius: "14px",
            background: "var(--surface2)",
            border: "1px solid var(--hair)",
            marginBottom: "22px",
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab("ticket")}
            style={seg(activeTab === "ticket")}
          >
            Тикет захиалах
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("login")}
            style={seg(activeTab === "login")}
          >
            Нэвтрэх
          </button>
        </div>

        {activeTab === "login" ? <LoginForm login={login} /> : <PublicTicketForm />}
      </div>

      {/* ── Below: announcements + engineers + partners + contacts ── */}
      <div
        style={{
          position: "relative",
          zIndex: 2,
          width: "min(960px,96vw)",
          display: "flex",
          flexDirection: "column",
          gap: "30px",
          marginTop: "6px",
          animation: "floatUp .6s .14s both",
        }}
      >
        <LoginAnnouncements items={announcements} />
        <LoginContacts />
      </div>
    </>
  );
}

// ── Icon-wrapped field (email / password) ──────────────────────────

function IconField({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className="auth-field-wrap"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "11px",
        height: "46px",
        padding: "0 14px",
        borderRadius: "13px",
        background: "var(--surface2)",
        border: "1px solid var(--hair)",
        transition: "border-color .16s, box-shadow .16s",
      }}
    >
      {icon}
      {children}
    </div>
  );
}

const bareInputStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  border: "none",
  background: "transparent",
  outline: "none",
  fontSize: "13.5px",
  color: "var(--text)",
  fontFamily: "inherit",
};

// ── Login form ─────────────────────────────────────────────────────

function LoginForm({ login }: { login: ReturnType<typeof useAuth>["login"] }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await login({ email, password });
      if (result.success) {
        toast.success("Амжилттай нэвтэрлээ");
        window.location.href = getDefaultPathForRole(result.role);
      } else {
        setError(result.error || "Нэвтрэх амжилтгүй");
      }
    } catch {
      setError("Сервертэй холбогдож чадсангүй. Дахин оролдоно уу.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ animation: "floatUpSm .3s ease both" }}>
      <h2 style={{ margin: "0 0 4px", fontSize: "22px", fontWeight: 800, letterSpacing: "-.5px" }}>
        Тавтай морил
      </h2>
      <p style={{ margin: "0 0 22px", fontSize: "13px", color: "var(--text2)" }}>
        Бүртгэлээрээ нэвтэрнэ үү
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        style={{ display: "flex", flexDirection: "column", gap: "14px" }}
      >
        <div>
          <label style={lblStyle}>Имэйл</label>
          <IconField icon={<Mail className="w-4 h-4 shrink-0" style={{ color: "var(--text3)" }} strokeWidth={1.9} />}>
            <input
              type="email"
              placeholder="email@bishrelt.mn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={bareInputStyle}
              required
            />
          </IconField>
        </div>

        <div>
          <label style={lblStyle}>Нууц үг</label>
          <IconField icon={<Lock className="w-4 h-4 shrink-0" style={{ color: "var(--text3)" }} strokeWidth={1.9} />}>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={bareInputStyle}
              required
            />
          </IconField>
        </div>

        {error && (
          <div style={errorBoxStyle}>
            <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--rose)" }} strokeWidth={2.2} />
            <span style={{ fontSize: "12.5px", color: "var(--rose)", fontWeight: 600 }}>{error}</span>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "-4px" }}>
          <span style={{ fontSize: "12px", color: "var(--text2)", cursor: "pointer" }}>
            Нууц үг мартсан?
          </span>
        </div>

        <AuthPrimaryButton type="submit" loading={loading}>
          Нэвтрэх
        </AuthPrimaryButton>
      </form>

      <p style={{ textAlign: "center", fontSize: "13px", color: "var(--text2)", margin: "18px 0 0" }}>
        Бүртгэлгүй юу?{" "}
        <Link href="/register" style={{ color: "var(--primary2)", fontWeight: 600 }} className="hover:underline">
          Бүртгүүлэх
        </Link>
      </p>
    </div>
  );
}

// ── Public ticket form ─────────────────────────────────────────────

function PublicTicketForm() {
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [callTypes, setCallTypes] = useState<CallTypeOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<PublicTicketResponse | null>(null);

  const [form, setForm] = useState({
    companyId: "",
    callType: "",
    fullName: "",
    position: "",
    phoneNumber: "",
    computerNumber: "",
    title: "",
    description: "",
  });

  useEffect(() => {
    Promise.all([
      api.get<CompanyOption[]>("/companies"),
      api.get<CallTypeOption[]>("/settings/call-types/active"),
    ]).then(([compRes, ctRes]) => {
      if (compRes.success && compRes.data) setCompanies(compRes.data);
      if (ctRes.success && ctRes.data) {
        const opts = ctRes.data.map((ct) => ({
          value: ct.value ?? (ct as unknown as { code: string }).code,
          label: ct.label,
          defaultPriority: ct.defaultPriority,
        }));
        setCallTypes(opts);
        if (opts.length > 0) setForm((f) => ({ ...f, callType: opts[0].value }));
      }
    });
  }, []);

  const set = (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async () => {
    setError("");
    if (!form.companyId) { setError("Компани сонгоно уу"); return; }
    if (!form.callType) { setError("Дуудлагын төрөл сонгоно уу"); return; }

    setLoading(true);
    const res = await api.post<PublicTicketResponse>("/tickets/public", {
      callType: form.callType,
      companyId: form.companyId,
      fullName: form.fullName,
      position: form.position || undefined,
      phoneNumber: form.phoneNumber,
      computerNumber: form.computerNumber || undefined,
      title: form.title,
      description: form.description,
    });

    if (res.success && res.data) {
      setSuccess(res.data);
    } else {
      setError(res.message || "Тикет үүсгэхэд алдаа гарлаа");
    }
    setLoading(false);
  };

  if (success) {
    return (
      <div style={{ textAlign: "center", padding: "8px 0 4px", animation: "floatUpSm .3s ease both" }}>
        <div
          style={{
            width: "62px",
            height: "62px",
            margin: "0 auto 16px",
            borderRadius: "50%",
            background: "color-mix(in srgb,var(--ok) 14%,transparent)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            animation: "popIn .5s cubic-bezier(.2,.8,.2,1) both",
          }}
        >
          <CheckCircle2 className="w-[30px] h-[30px]" style={{ color: "var(--ok)" }} strokeWidth={2.4} />
        </div>
        <h3 style={{ margin: "0 0 6px", fontSize: "19px", fontWeight: 800, letterSpacing: "-.4px" }}>
          Тикет бүртгэгдлээ!
        </h3>
        <p style={{ margin: "0 0 18px", fontSize: "13px", color: "var(--text2)", lineHeight: 1.55 }}>
          Таны хүсэлт хүлээн авагдлаа. Манай инженер тантай удахгүй холбоо барина.
        </p>
        <div
          style={{
            background: "var(--surface2)",
            border: "1px solid var(--hair)",
            borderRadius: "15px",
            padding: "15px 17px",
            textAlign: "left",
            marginBottom: "18px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: "10px", borderBottom: "1px solid var(--hair2)" }}>
            <span style={{ fontSize: "11.5px", color: "var(--text3)" }}>Тикетийн дугаар</span>
            <span style={{ fontFamily: "ui-monospace,monospace", fontWeight: 700, color: "var(--primary2)", fontSize: "14px" }}>
              {success.ticketNumber}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0 0" }}>
            <span style={{ fontSize: "11.5px", color: "var(--text3)" }}>Гарчиг</span>
            <span style={{ fontSize: "12.5px", color: "var(--text)", maxWidth: "60%", textAlign: "right" }}>
              {success.title}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setSuccess(null);
            setForm({ companyId: "", callType: callTypes[0]?.value ?? "", fullName: "", position: "", phoneNumber: "", computerNumber: "", title: "", description: "" });
          }}
          style={{
            width: "100%",
            height: "46px",
            borderRadius: "14px",
            border: "1px solid var(--hair)",
            background: "var(--surface2)",
            color: "var(--text)",
            fontSize: "13.5px",
            fontWeight: 600,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          Шинэ тикет үүсгэх
        </button>
      </div>
    );
  }

  return (
    <div style={{ animation: "floatUpSm .3s ease both" }}>
      <h2 style={{ margin: "0 0 4px", fontSize: "22px", fontWeight: 800, letterSpacing: "-.5px" }}>
        Тикет захиалах
      </h2>
      <p style={{ margin: "0 0 18px", fontSize: "13px", color: "var(--text2)" }}>
        Бүртгэлгүйгээр дуудлага илгээх
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        style={{ display: "flex", flexDirection: "column", gap: "12px" }}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <div>
            <label style={lblStyle}>Компани <span style={{ color: "var(--rose)" }}>*</span></label>
            <AuthSelect
              value={form.companyId}
              onChange={(v) => setForm((f) => ({ ...f, companyId: v }))}
              options={companies.map((c) => ({ value: c.id, label: c.name }))}
              placeholder="Сонгох..."
            />
          </div>
          <div>
            <label style={lblStyle}>Төрөл <span style={{ color: "var(--rose)" }}>*</span></label>
            <AuthSelect
              value={form.callType}
              onChange={(v) => setForm((f) => ({ ...f, callType: v }))}
              options={callTypes.map((ct) => ({ value: ct.value, label: ct.label }))}
              placeholder="Сонгох..."
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <div>
            <label style={lblStyle}>Овог нэр <span style={{ color: "var(--rose)" }}>*</span></label>
            <input value={form.fullName} onChange={set("fullName")} placeholder="Бат-Эрдэнэ" style={fieldStyle} required />
          </div>
          <div>
            <label style={lblStyle}>Утас <span style={{ color: "var(--rose)" }}>*</span></label>
            <input value={form.phoneNumber} onChange={set("phoneNumber")} placeholder="+976 ..." style={fieldStyle} required />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
          <div>
            <label style={lblStyle}>Албан тушаал</label>
            <input value={form.position} onChange={set("position")} placeholder="Менежер" style={fieldStyle} />
          </div>
          <div>
            <label style={lblStyle}>Компьютер №</label>
            <input value={form.computerNumber} onChange={set("computerNumber")} placeholder="PC-001" style={fieldStyle} />
          </div>
        </div>

        <div>
          <label style={lblStyle}>Гарчиг <span style={{ color: "var(--rose)" }}>*</span></label>
          <input value={form.title} onChange={set("title")} placeholder="Асуудлыг товч бичнэ үү" style={fieldStyle} required />
        </div>

        <div>
          <label style={lblStyle}>Дэлгэрэнгүй <span style={{ color: "var(--rose)" }}>*</span></label>
          <textarea value={form.description} onChange={set("description")} placeholder="Асуудлыг дэлгэрэнгүй..." style={areaStyle} required />
        </div>

        {error && (
          <div style={errorBoxStyle}>
            <AlertCircle className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--rose)" }} strokeWidth={2.2} />
            <span style={{ fontSize: "12.5px", color: "var(--rose)", fontWeight: 600 }}>{error}</span>
          </div>
        )}

        <AuthPrimaryButton type="submit" loading={loading}>
          Тикет илгээх
        </AuthPrimaryButton>
      </form>
    </div>
  );
}
