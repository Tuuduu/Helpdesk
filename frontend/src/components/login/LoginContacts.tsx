"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Phone, Mail, Headphones, Building2, User, MapPin } from "lucide-react";
import { api } from "@/lib/api";
import { getInitials } from "@/lib/utils";

interface EngineerInfo {
  id: string;
  fullName: string;
  position?: string;
  phone?: string;
  email?: string;
  avatarUrl?: string;
}

interface VendorInfo {
  id: string;
  vendorTypeName: string;
  companyName: string;
  accountManager?: string;
  phone?: string;
  email?: string;
  description?: string;
}

interface OrgInfo {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
}

interface ContactsResponse {
  engineers: EngineerInfo[];
  vendors: VendorInfo[];
  org?: OrgInfo | null;
}

export function LoginContacts() {
  const [data, setData] = useState<ContactsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<ContactsResponse>("/public/contacts")
      .then((res) => {
        if (res.success && res.data) setData(res.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) return null;

  const { engineers, vendors, org } = data;
  const footer = [
    org?.phone && { label: "Утас", value: org.phone, icon: Phone },
    org?.email && { label: "И-мэйл", value: org.email, icon: Mail },
    org?.address && { label: "Байршил", value: org.address, icon: MapPin },
  ].filter(Boolean) as { label: string; value: string; icon: typeof Phone }[];

  const hasAny = engineers.length > 0 || vendors.length > 0 || footer.length > 0;
  if (!hasAny) return null;

  return (
    <>
      {engineers.length > 0 && (
        <section>
          <SectionHeader icon={<Headphones className="w-[17px] h-[17px]" strokeWidth={1.9} style={{ color: "rgba(255,255,255,.7)" }} />} title="МТ-ийн дуудлагын инженерүүд" count={engineers.length} />
          <MarqueeRow
            speed={Math.max(40, 90 - engineers.length * 4)}
            items={engineers.map((e) => (<EngineerCard key={e.id} engineer={e} />))}
          />
        </section>
      )}

      {vendors.length > 0 && (
        <section>
          <SectionHeader icon={<Building2 className="w-[17px] h-[17px]" strokeWidth={1.9} style={{ color: "rgba(255,255,255,.7)" }} />} title="Харилцагч компаниудын лавлах" count={vendors.length} />
          <MarqueeRow
            speed={Math.max(35, 75 - vendors.length * 3)}
            reverse
            items={vendors.map((v) => (<VendorCard key={v.id} vendor={v} />))}
          />
        </section>
      )}

      {footer.length > 0 && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "14px 30px",
            paddingTop: "8px",
            borderTop: "1px solid rgba(255,255,255,.1)",
          }}
        >
          {footer.map(({ label, value, icon: Icon }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "9px",
                  background: "rgba(255,255,255,.09)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Icon className="w-[15px] h-[15px]" strokeWidth={1.9} style={{ color: "rgba(255,255,255,.85)" }} />
              </div>
              <div style={{ lineHeight: 1.25 }}>
                <div style={{ fontSize: "9.5px", color: "rgba(255,255,255,.45)", fontWeight: 700, textTransform: "uppercase", letterSpacing: ".5px" }}>
                  {label}
                </div>
                <div style={{ fontSize: "13px", color: "#fff", fontWeight: 600 }}>{value}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function SectionHeader({ icon, title, count }: { icon: ReactNode; title: string; count: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "9px", marginBottom: "13px" }}>
      {icon}
      <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "rgba(255,255,255,.92)", letterSpacing: ".2px" }}>
        {title}
      </h3>
      <span style={{ fontSize: "11px", fontWeight: 700, color: "#fff", background: "rgba(255,255,255,.14)", padding: "2px 9px", borderRadius: "999px" }}>
        {count}
      </span>
      <span style={{ marginLeft: "auto", fontSize: "10.5px", fontWeight: 600, color: "rgba(255,255,255,.38)" }}>
        Заагч тавьбал түр зогсоно
      </span>
    </div>
  );
}

// ── Marquee row ──
// Картууд контейнерээс хальж байж л урсана (цөөн байвал голлон зогсоно).
// Хангалттай их үед: тасралтгүй гүйлт + hover зогсоох + чирэх боломж.

const MARQUEE_GAP = 13;

function MarqueeRow({
  items,
  speed = 60,
  reverse = false,
}: {
  items: React.ReactNode[];
  speed?: number;
  reverse?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const firstSetRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const wrapWidthRef = useRef(0);
  const isHoveringRef = useRef(false);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, offset: 0 });
  const movedRef = useRef(0);
  const [animate, setAnimate] = useState(false);

  // Хэмжилт: нэг хувь контейнерээс хальж байвал л урсгана
  useEffect(() => {
    const measure = () => {
      const c = containerRef.current;
      const first = firstSetRef.current;
      if (!c || !first) return;
      const single = first.scrollWidth;
      wrapWidthRef.current = single + MARQUEE_GAP;
      const need = single > c.clientWidth + 4;
      setAnimate(need);
      if (!need && trackRef.current) {
        offsetRef.current = 0;
        trackRef.current.style.transform = "";
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (containerRef.current) ro.observe(containerRef.current);
    if (firstSetRef.current) ro.observe(firstSetRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [items.length]);

  // Гүйлтийн давталт (зөвхөн хальсан үед)
  useEffect(() => {
    if (!animate) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const w = wrapWidthRef.current;
      if (w > 0 && !isHoveringRef.current && !isDraggingRef.current && trackRef.current) {
        const direction = reverse ? 1 : -1;
        offsetRef.current = wrap(offsetRef.current + direction * speed * dt, w);
        trackRef.current.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate, reverse, speed]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!animate) return;
    isDraggingRef.current = true;
    movedRef.current = 0;
    dragStartRef.current = { x: e.clientX, offset: offsetRef.current };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || !trackRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    movedRef.current = Math.max(movedRef.current, Math.abs(dx));
    const w = wrapWidthRef.current;
    offsetRef.current = w > 0 ? wrap(dragStartRef.current.offset + dx, w) : dragStartRef.current.offset + dx;
    trackRef.current.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    isDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };
  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (movedRef.current > 4) {
      e.preventDefault();
      e.stopPropagation();
      movedRef.current = 0;
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden select-none ${animate ? "marquee-mask cursor-grab active:cursor-grabbing" : ""}`}
      style={{ padding: "4px 0 10px" }}
      onMouseEnter={() => (isHoveringRef.current = true)}
      onMouseLeave={() => (isHoveringRef.current = false)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClickCapture={onClickCapture}
    >
      <div
        ref={trackRef}
        className="flex"
        style={{
          gap: `${MARQUEE_GAP}px`,
          willChange: "transform",
          width: animate ? "max-content" : "100%",
          justifyContent: animate ? "flex-start" : "center",
        }}
      >
        <div ref={firstSetRef} className="flex shrink-0" style={{ gap: `${MARQUEE_GAP}px` }}>
          {items.map((item, i) => (
            <div key={i} className="shrink-0 pointer-events-auto">{item}</div>
          ))}
        </div>
        {animate && (
          <div className="flex shrink-0" style={{ gap: `${MARQUEE_GAP}px` }} aria-hidden>
            {items.map((item, i) => (
              <div key={i} className="shrink-0 pointer-events-auto">{item}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function wrap(value: number, span: number): number {
  while (value <= -span) value += span;
  while (value > 0) value -= span;
  return value;
}

// ── Cards (white var(--card) on dark hero) ──────────────────────────

const cardStyle: React.CSSProperties = {
  padding: "16px 18px",
  borderRadius: "18px",
  background: "var(--card)",
  border: "1px solid var(--hair)",
  color: "var(--text)",
  boxShadow: "0 18px 40px -24px rgba(0,0,0,.5)",
  transition: "transform .2s",
};

function lift(up: boolean) {
  return (e: React.MouseEvent<HTMLDivElement>) => {
    e.currentTarget.style.transform = up ? "translateY(-3px)" : "none";
  };
}

function EngineerCard({ engineer: e }: { engineer: EngineerInfo }) {
  return (
    <div style={{ ...cardStyle, width: "262px" }} onMouseEnter={lift(true)} onMouseLeave={lift(false)}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "13px" }}>
        <div
          style={{
            width: "44px",
            height: "44px",
            borderRadius: "50%",
            flexShrink: 0,
            background: "linear-gradient(135deg,var(--violet),var(--primary2))",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            fontWeight: 700,
            fontSize: "14px",
          }}
        >
          {getInitials(e.fullName)}
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: "13.5px", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {e.fullName}
          </div>
          {e.position && (
            <div style={{ fontSize: "11px", color: "var(--text3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {e.position}
            </div>
          )}
        </div>
      </div>
      {e.phone && (
        <a href={`tel:${e.phone}`} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", color: "var(--text2)", marginBottom: "6px" }}>
          <Phone className="w-[13px] h-[13px] shrink-0" strokeWidth={2} style={{ color: "var(--text3)" }} />
          <span style={{ fontFamily: "ui-monospace,monospace" }}>{e.phone}</span>
        </a>
      )}
      {e.email && (
        <a href={`mailto:${e.email}`} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--text2)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          <Mail className="w-[13px] h-[13px] shrink-0" strokeWidth={2} style={{ color: "var(--text3)" }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{e.email}</span>
        </a>
      )}
    </div>
  );
}

function VendorCard({ vendor: v }: { vendor: VendorInfo }) {
  return (
    <div style={{ ...cardStyle, width: "280px" }} onMouseEnter={lift(true)} onMouseLeave={lift(false)}>
      <div style={{ fontSize: "10px", fontWeight: 700, letterSpacing: ".6px", color: "var(--text3)", textTransform: "uppercase", marginBottom: "5px" }}>
        {v.vendorTypeName}
      </div>
      <div style={{ fontSize: "14.5px", fontWeight: 700, marginBottom: "11px" }}>{v.companyName}</div>
      {v.accountManager && (
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", color: "var(--text2)", marginBottom: "6px" }}>
          <User className="w-[13px] h-[13px] shrink-0" strokeWidth={2} style={{ color: "var(--text3)" }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.accountManager}</span>
        </div>
      )}
      {v.phone && (
        <a
          href={`tel:${v.phone}`}
          style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", color: "var(--text2)", paddingBottom: v.description ? "11px" : 0, borderBottom: v.description ? "1px solid var(--hair2)" : "none" }}
        >
          <Phone className="w-[13px] h-[13px] shrink-0" strokeWidth={2} style={{ color: "var(--text3)" }} />
          <span style={{ fontFamily: "ui-monospace,monospace" }}>{v.phone}</span>
        </a>
      )}
      {v.description && (
        <div style={{ fontSize: "11.5px", color: "var(--text3)", marginTop: "10px", lineHeight: 1.5 }}>{v.description}</div>
      )}
    </div>
  );
}
