"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AlertTriangle, Bell, CheckCircle2, Clock, Mail, MessageSquare, Send, X } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { Button, GlassPanel, Input, Spinner } from "@/components/ui";
import type { ApiResponse } from "@/types/api";
import type {
  ChannelSendResult,
  NotificationSettings,
  NotificationSettingsResponse,
} from "@/types/notificationSettings";

// Backend-ийн NotificationSettings-тэй ижил хязгаар (сервер дахин шалгана)
const MIN_MINUTES = 1;
const MAX_MINUTES = 24 * 60;
const MAX_RECIPIENTS = 30;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULTS: NotificationSettings = {
  teamsGroupUrl: "",
  teamsNewTicket: true,
  teamsUnanswered: false,
  teamsServerRoom: true,
  emailEnabled: false,
  emailRecipients: [],
  emailNewTicket: true,
  emailServerRoom: true,
  emailPersonal: true,
  unansweredEnabled: true,
  unansweredMinutes: 10,
  unansweredRecipients: [],
};

/** Backend алдааг errors[]-д буцаадаг — эхнийхийг нь харуулна */
function errorOf(res: ApiResponse<unknown>, fallback: string): string {
  return res.errors?.[0] || res.message || fallback;
}

function formatWhen(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * SuperAdmin: Teams групп чат болон имэйл мэдэгдлийн тохиргоо —
 * хаашаа, юуг илгээх, хариу өгөөгүй тикетийг хэдэн минутын дараа сануулах.
 */
export function NotificationsTab() {
  const { user } = useAuth();
  const [data, setData] = useState<NotificationSettingsResponse | null>(null);
  const [form, setForm] = useState<NotificationSettings>(DEFAULTS);
  const [minutesText, setMinutesText] = useState("10");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [testingTeams, setTestingTeams] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);

  const apply = useCallback((res: NotificationSettingsResponse) => {
    const s: NotificationSettings = {
      ...DEFAULTS,
      ...res.settings,
      teamsGroupUrl: res.settings.teamsGroupUrl ?? "",
      emailRecipients: res.settings.emailRecipients ?? [],
      unansweredRecipients: res.settings.unansweredRecipients ?? [],
    };
    setData({ ...res, settings: s });
    setForm(s);
    setMinutesText(String(s.unansweredMinutes));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get<NotificationSettingsResponse>("/settings/notifications");
      if (res.success && res.data) apply(res.data);
      else setLoadError(errorOf(res, "Мэдэгдлийн тохиргоог уншиж чадсангүй"));
    } catch {
      setLoadError("Сүлжээний алдаа — мэдэгдлийн тохиргоог уншиж чадсангүй");
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => {
    load();
  }, [load]);

  // Туршилтын имэйлийг анхдагчаар өөрийн хаягаар дүүргэнэ
  const myEmail = user?.email;
  useEffect(() => {
    if (myEmail) setTestEmail((v) => v || myEmail);
  }, [myEmail]);

  const set = <K extends keyof NotificationSettings>(key: K, value: NotificationSettings[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const minutes = Number(minutesText);
  const minutesError =
    !Number.isInteger(minutes) || minutes < MIN_MINUTES || minutes > MAX_MINUTES
      ? `${MIN_MINUTES}-${MAX_MINUTES} минутын хооронд бүхэл тоо оруулна уу`
      : null;

  const teamsUrl = (form.teamsGroupUrl ?? "").trim();
  const teamsUrlError =
    teamsUrl && !/^https:\/\/\S+$/i.test(teamsUrl) ? "URL нь https:// -ээр эхэлсэн бүтэн хаяг байх ёстой" : null;

  const payload: NotificationSettings = { ...form, teamsGroupUrl: teamsUrl, unansweredMinutes: minutes };
  const dirty =
    !!data &&
    JSON.stringify({ ...data.settings, updatedBy: null, updatedAt: null }) !==
      JSON.stringify({ ...payload, updatedBy: null, updatedAt: null });

  const save = async () => {
    if (minutesError) { toast.error(minutesError); return; }
    if (teamsUrlError) { toast.error(teamsUrlError); return; }

    setSaving(true);
    try {
      const res = await api.put<NotificationSettingsResponse>("/settings/notifications", payload);
      if (res.success && res.data) {
        apply(res.data);
        toast.success(res.message || "Мэдэгдлийн тохиргоо хадгалагдлаа");
      } else {
        toast.error(errorOf(res, "Тохиргоог хадгалж чадсангүй"));
      }
    } catch {
      toast.error("Сүлжээний алдаа — тохиргоог хадгалж чадсангүй");
    } finally {
      setSaving(false);
    }
  };

  const runTest = async (
    body: { channel: "teams"; teamsUrl?: string } | { channel: "email"; email?: string },
    okText: string,
    setBusy: (b: boolean) => void
  ) => {
    setBusy(true);
    try {
      const res = await api.post<ChannelSendResult>("/settings/notifications/test", body);
      if (res.success && res.data?.ok) toast.success(okText, { duration: 6000 });
      else
        toast.error(
          res.success ? res.data?.detail || "Илгээж чадсангүй" : errorOf(res, "Илгээж чадсангүй"),
          { duration: 9000 }
        );
    } catch {
      toast.error("Сүлжээний алдаа — туршилт амжилтгүй");
    } finally {
      setBusy(false);
    }
  };

  const testTeams = () => {
    if (!teamsUrl) { toast.error("Эхлээд Teams-ийн Workflow URL-аа оруулна уу"); return; }
    if (teamsUrlError) { toast.error(teamsUrlError); return; }
    void runTest(
      { channel: "teams", teamsUrl },
      "Teams руу туршилтын мэдэгдэл илгээгдлээ — групп чатаа шалгана уу",
      setTestingTeams
    );
  };

  const testMail = () => {
    const to = testEmail.trim();
    if (!EMAIL_RE.test(to)) { toast.error("Туршилтын имэйл очих хаягаа зөв оруулна уу"); return; }
    void runTest(
      { channel: "email", email: to },
      `Туршилтын имэйл ${to} хаяг руу илгээгдлээ`,
      setTestingEmail
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <GlassPanel className="max-w-[560px]">
        <p className="text-[13px] font-medium" style={{ color: "var(--rose)" }}>
          {loadError ?? "Мэдэгдлийн тохиргоог уншиж чадсангүй"}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={load}>
          Дахин оролдох
        </Button>
      </GlassPanel>
    );
  }

  const channel = data.emailChannel;
  const defaults = data.defaultRecipients;
  const defaultsHint =
    defaults.length > 0
      ? `Хоосон орхивол идэвхтэй бүх админ руу очно: ${defaults.join(", ")}`
      : "Хоосон орхивол идэвхтэй бүх админ руу очно.";

  return (
    <div className="max-w-[1120px]">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        {/* ── Teams ── */}
        <GlassPanel>
          <PanelTitle
            icon={<MessageSquare className="w-4 h-4" />}
            title="Teams групп чат"
            desc="IT-ийн групп чатад мэдэгдэл бүр НЭГ карт болж ирнэ (админ бүрээр давтагдахгүй)."
          />

          <Input
            label="Workflow URL"
            value={form.teamsGroupUrl ?? ""}
            onChange={(e) => set("teamsGroupUrl", e.target.value)}
            placeholder="https://…"
            autoComplete="off"
            spellCheck={false}
            error={teamsUrlError ?? undefined}
            helperText={teamsUrl ? undefined : "Хоосон үед Teams руу юу ч илгээхгүй."}
          />

          <div className="mt-2 flex items-center gap-2.5 flex-wrap">
            <Button
              variant="secondary"
              size="sm"
              onClick={testTeams}
              loading={testingTeams}
              disabled={!teamsUrl}
              icon={<Send className="w-3.5 h-3.5" />}
            >
              Туршиж үзэх
            </Button>
            <button
              type="button"
              onClick={() => setHelpOpen((o) => !o)}
              aria-expanded={helpOpen}
              className="text-[12px] font-semibold text-[var(--primary2)] hover:underline"
            >
              URL-ыг хэрхэн авах вэ?
            </button>
          </div>

          {helpOpen && (
            <ol className="mt-3 pl-5 list-decimal text-[12px] leading-[1.6] text-[var(--text2)] space-y-0.5">
              <li>Teams дээр IT-ийн групп чатаа нээнэ.</li>
              <li>
                Чатын <b>⋯ (More options)</b> → <b>Workflows</b> гэж орно.
              </li>
              <li>
                <b>“Send webhook alerts to a chat”</b> загварыг сонгоод нэр өгч <b>Next</b> дарна.
              </li>
              <li>Чат зөв сонгогдсоныг шалгаад <b>Add workflow</b> дарна.</li>
              <li>Гарч ирсэн URL-ыг хуулж дээрх талбарт тавиад “Туршиж үзэх” дарна.</li>
            </ol>
          )}

          <Divider label="Чатад юуг илгээх вэ" />
          <ToggleRow
            label="Шинэ тикет ирэхэд"
            checked={form.teamsNewTicket}
            onChange={(v) => set("teamsNewTicket", v)}
          />
          <ToggleRow
            label="Серверийн өрөөний сэрэмжлэл"
            hint="Температур/чийгшил хязгаараас гарах, агааржуулагч холбогдохгүй болох, сэргэх үед."
            checked={form.teamsServerRoom}
            onChange={(v) => set("teamsServerRoom", v)}
          />
          <ToggleRow
            label="Хариу өгөөгүй тикетийн сануулга"
            checked={form.teamsUnanswered}
            onChange={(v) => set("teamsUnanswered", v)}
          />
        </GlassPanel>

        {/* ── Имэйл ── */}
        <GlassPanel>
          <PanelTitle
            icon={<Mail className="w-4 h-4" />}
            title="Имэйл (Outlook)"
            desc={
              channel.configured
                ? `Илгээгч: ${channel.sender ?? "—"}${channel.provider === "Graph" ? " · Microsoft 365" : ""}`
                : "Мэдэгдлийг Outlook руу имэйлээр илгээнэ."
            }
          />

          {!channel.configured && (
            <Notice tone="var(--warn)" icon={<AlertTriangle className="w-4 h-4" strokeWidth={2} />}>
              Серверт имэйл илгээх суваг (Microsoft 365) хараахан холбогдоогүй байна. Доорх унтраалгыг
              асаасан ч суваг холбогдох хүртэл имэйл явахгүй.
            </Notice>
          )}

          <ToggleRow
            label="Имэйл мэдэгдэл илгээх"
            hint="Унтраалттай үед систем нэг ч имэйл илгээхгүй."
            checked={form.emailEnabled}
            onChange={(v) => set("emailEnabled", v)}
          />

          <div className={cn(!form.emailEnabled && "opacity-60")}>
            <EmailListEditor
              label="Хүлээн авагчид"
              value={form.emailRecipients}
              onChange={(v) => set("emailRecipients", v)}
              hint={defaultsHint}
            />

            <Divider label="Имэйлээр юуг илгээх вэ" />
            <ToggleRow
              label="Шинэ тикет ирэхэд"
              checked={form.emailNewTicket}
              onChange={(v) => set("emailNewTicket", v)}
            />
            <ToggleRow
              label="Серверийн өрөөний сэрэмжлэл"
              checked={form.emailServerRoom}
              onChange={(v) => set("emailServerRoom", v)}
            />
            <ToggleRow
              label="Хувь хүнд чиглэсэн мэдэгдэл"
              hint="Танд тикет хуваарилагдлаа, төлөв өөрчлөгдлөө, шилжүүлгийн зөвшөөрөл гэх мэт — тухайн хүний өөрийн имэйл рүү."
              checked={form.emailPersonal}
              onChange={(v) => set("emailPersonal", v)}
            />
          </div>

          <Divider label="Туршилт" />
          <div className="flex items-end gap-2.5 flex-wrap">
            <div className="flex-1 min-w-[200px]">
              <Input
                label="Туршилтын имэйл очих хаяг"
                type="email"
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="name@bishrelt.mn"
              />
            </div>
            <Button
              variant="secondary"
              onClick={testMail}
              loading={testingEmail}
              disabled={!channel.configured}
              icon={<Send className="w-3.5 h-3.5" />}
            >
              Илгээх
            </Button>
          </div>
          <p className="text-[11.5px] text-[var(--text3)] mt-1.5 leading-[1.45]">
            Туршилтын имэйл дээрх унтраалгаас үл хамааран нэг удаа илгээгдэнэ.
          </p>
        </GlassPanel>

        {/* ── Хариу өгөөгүй тикет ── */}
        <GlassPanel className="xl:col-span-2">
          <PanelTitle
            icon={<Clock className="w-4 h-4" />}
            title="Хариу өгөөгүй тикетийн сануулга"
            desc="Шинэ тикетийн төлөв тогтоосон хугацаанд “Шинэ” хэвээр (хэн ч хүлээж аваагүй) байвал нэг удаа сануулна."
          />

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] gap-x-8 gap-y-2">
            <div>
              <ToggleRow
                label="Сануулга илгээх"
                checked={form.unansweredEnabled}
                onChange={(v) => set("unansweredEnabled", v)}
              />
              <div className={cn("mt-1.5", !form.unansweredEnabled && "opacity-60")}>
                <Input
                  label="Хэдэн минутын дараа сануулах"
                  type="number"
                  inputMode="numeric"
                  min={MIN_MINUTES}
                  max={MAX_MINUTES}
                  step={1}
                  value={minutesText}
                  onChange={(e) => setMinutesText(e.target.value)}
                  error={minutesError ?? undefined}
                />
              </div>
            </div>

            <div className={cn(!form.unansweredEnabled && "opacity-60")}>
              <EmailListEditor
                label="Сануулга хүлээн авагчид (имэйл)"
                value={form.unansweredRecipients}
                onChange={(v) => set("unansweredRecipients", v)}
                hint="Хоосон орхивол дээрх “Имэйл” хэсгийн хүлээн авагчид руу очно."
              />
              {form.unansweredEnabled && !form.emailEnabled && (
                <Notice tone="var(--mut)" icon={<Bell className="w-4 h-4" strokeWidth={2} />}>
                  Имэйл мэдэгдэл унтраалттай байгаа тул сануулга имэйлээр явахгүй
                  {form.teamsUnanswered && teamsUrl ? " (Teams групп чатад очно)." : "."}
                </Notice>
              )}
            </div>
          </div>
        </GlassPanel>
      </div>

      {/* ── Хадгалах ── */}
      <div className="mt-4 flex items-center gap-3 flex-wrap">
        <Button onClick={save} loading={saving} disabled={!dirty || !!minutesError || !!teamsUrlError}>
          Хадгалах
        </Button>
        {dirty ? (
          <span className="text-[12px] font-medium" style={{ color: "var(--warn)" }}>
            Хадгалаагүй өөрчлөлт байна
          </span>
        ) : (
          data.settings.updatedAt && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text3)]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Сүүлд хадгалсан: {formatWhen(data.settings.updatedAt)}
              {data.settings.updatedBy && ` · ${data.settings.updatedBy}`}
            </span>
          )
        )}
      </div>
    </div>
  );
}

// ── Жижиг хэсгүүд ───────────────────────────────────────────────────

function PanelTitle({ icon, title, desc }: { icon: React.ReactNode; title: string; desc?: string }) {
  return (
    <div className="flex items-start gap-2.5 mb-4">
      <div
        className="w-[30px] h-[30px] rounded-[9px] flex items-center justify-center shrink-0"
        style={{
          background: "color-mix(in srgb, var(--primary) 13%, transparent)",
          color: "var(--primary2)",
        }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <h3 className="text-[14.5px] font-bold text-[var(--text)] leading-[1.3]">{title}</h3>
        {desc && <p className="text-xs text-[var(--text2)] mt-0.5 leading-[1.45] break-words">{desc}</p>}
      </div>
    </div>
  );
}

function Divider({ label }: { label: string }) {
  return (
    <div className="mt-4 pt-3.5 mb-1 border-t border-[var(--hair2)] text-[11px] font-bold uppercase tracking-[0.5px] text-[var(--text3)]">
      {label}
    </div>
  );
}

function Notice({
  tone,
  icon,
  children,
}: {
  tone: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 px-3.5 py-2.5 my-2 rounded-[12px]"
      style={{
        background: `color-mix(in srgb, ${tone} 10%, transparent)`,
        border: `1px solid color-mix(in srgb, ${tone} 26%, transparent)`,
      }}
    >
      <span className="shrink-0 mt-px" style={{ color: tone }}>
        {icon}
      </span>
      <span className="text-[12.5px] font-medium text-[var(--text2)] leading-[1.5]">{children}</span>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3 py-[7px] cursor-pointer select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className="relative mt-px w-9 h-5 rounded-full shrink-0 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary2)]"
        style={{ background: checked ? "var(--primary2)" : "var(--mut)" }}
      >
        <span
          className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform"
          style={{ transform: checked ? "translateX(16px)" : "none" }}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-[var(--text)]">{label}</span>
        {hint && (
          <span className="block text-[11.5px] text-[var(--text3)] mt-0.5 leading-[1.45]">{hint}</span>
        )}
      </span>
    </label>
  );
}

/** Имэйл хаягуудын жагсаалт — Enter, таслал эсвэл зайгаар нэмнэ */
function EmailListEditor({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  hint?: string;
}) {
  const [draft, setDraft] = useState("");

  const commit = (raw: string): boolean => {
    const parts = raw
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return true;

    const bad = parts.find((p) => !EMAIL_RE.test(p));
    if (bad) {
      toast.error(`Имэйл хаяг буруу байна: ${bad}`);
      return false;
    }

    const next = [...value];
    for (const p of parts) {
      if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p);
    }
    if (next.length > MAX_RECIPIENTS) {
      toast.error(`Хүлээн авагчийн тоо ${MAX_RECIPIENTS}-аас хэтрэхгүй байх ёстой`);
      return false;
    }
    onChange(next);
    setDraft("");
    return true;
  };

  return (
    <div className="mt-2">
      <span className="block text-sm font-medium text-gray-700 mb-1.5">{label}</span>
      <div className="input-glass flex flex-wrap items-center gap-1.5 !py-1.5 !px-2 min-h-[42px]">
        {value.map((email) => (
          <span
            key={email}
            className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full text-[12px] font-medium"
            style={{
              background: "color-mix(in srgb, var(--primary2) 12%, transparent)",
              border: "1px solid color-mix(in srgb, var(--primary2) 26%, transparent)",
              color: "var(--text)",
            }}
          >
            {email}
            <button
              type="button"
              aria-label={`${email} хаягийг хасах`}
              onClick={() => onChange(value.filter((v) => v !== email))}
              className="w-4 h-4 rounded-full inline-flex items-center justify-center text-[var(--text3)] hover:text-[var(--rose)]"
            >
              <X className="w-3 h-3" strokeWidth={2.4} />
            </button>
          </span>
        ))}
        <input
          type="text"
          inputMode="email"
          aria-label={label}
          value={draft}
          onChange={(e) => {
            const v = e.target.value;
            // Таслал/зай бичмэгц (эсвэл олон хаяг хуулж тавихад) шууд нэмнэ
            if (/[\s,;]/.test(v)) {
              if (!commit(v)) setDraft(v.replace(/[\s,;]+$/, ""));
            } else {
              setDraft(v);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit(draft);
            } else if (e.key === "Backspace" && !draft && value.length > 0) {
              onChange(value.slice(0, -1));
            }
          }}
          onBlur={() => {
            if (draft.trim()) commit(draft);
          }}
          placeholder={value.length === 0 ? "name@bishrelt.mn" : ""}
          autoComplete="off"
          spellCheck={false}
          className="flex-1 min-w-[160px] bg-transparent outline-none text-sm py-1 px-1 text-[var(--text)] placeholder:text-[var(--text3)]"
        />
      </div>
      {hint && <p className="text-[11.5px] text-[var(--text3)] mt-1.5 leading-[1.45] break-words">{hint}</p>}
    </div>
  );
}
