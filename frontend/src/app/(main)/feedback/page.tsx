"use client";

import { useState, useEffect, useCallback } from "react";
import { Star, MessageSquare, Search, X } from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { Pagination, Spinner } from "@/components/ui";
import type { FeedbackResponse, FeedbackFilterRequest } from "@/types/feedback";
import type { PagedResult } from "@/types/api";

function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  return (
    <div className="flex items-center gap-[3px]">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          style={{
            width: size,
            height: size,
            color: i < rating ? "var(--warn)" : "var(--hair)",
            fill: "currentColor",
          }}
        />
      ))}
    </div>
  );
}

const AVATAR_COLORS = [
  "var(--blue)",
  "var(--violet)",
  "var(--teal)",
  "var(--rose)",
  "var(--ok)",
  "var(--warn)",
];

function avatarColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 9973;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function FeedbackCard({ fb }: { fb: FeedbackResponse }) {
  const name = fb.submittedByName || fb.guestName || "—";
  return (
    <div className="glass flex items-start gap-3.5 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lg)]">
      <div
        className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-[14px] text-white"
        style={{ background: avatarColor(name) }}
      >
        {initials(name)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[14px] font-bold text-[var(--text)]">{name}</span>
          <span className="font-mono text-[11.5px] font-semibold text-[var(--primary2)]">
            {fb.ticketNumber}
          </span>
          <span className="text-[12px] text-[var(--text3)]">· {fb.ticketTitle}</span>
        </div>
        {fb.comment && (
          <p className="mt-2 text-[13px] leading-[1.55] text-[var(--text2)]">
            {fb.comment}
          </p>
        )}
        <div className="mt-2 text-[11px] text-[var(--text3)]">
          {formatDateTime(fb.createdAt)}
        </div>
      </div>
      <div className="flex-shrink-0 pt-0.5">
        <Stars rating={fb.rating} />
      </div>
    </div>
  );
}

export default function FeedbackPage() {
  const { isAdminOrAbove } = useAuth();

  const [data, setData] = useState<PagedResult<FeedbackResponse> | null>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<FeedbackFilterRequest>({
    page: 1,
    pageSize: 20,
    search: "",
    rating: undefined,
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint = isAdminOrAbove ? "/feedback" : "/feedback/my";
      const params: Record<string, string | number | boolean | undefined> = {
        page: filters.page,
        pageSize: filters.pageSize,
      };
      if (isAdminOrAbove) {
        if (filters.search) params.search = filters.search;
        if (filters.rating) params.rating = filters.rating;
      }
      if (isAdminOrAbove) {
        const res = await api.get<PagedResult<FeedbackResponse>>(endpoint, params);
        if (res.success && res.data) {
          setData(res.data);
        }
      } else {
        const res = await api.get<FeedbackResponse[]>(endpoint);
        if (res.success && res.data) {
          // User харагдац — бүх өгөгдлийг татаад client талд 20-оор хуудаслана
          const all = res.data as FeedbackResponse[];
          const pageSize = filters.pageSize ?? 20;
          const totalCount = all.length;
          const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
          const page = Math.min(filters.page ?? 1, totalPages);
          const start = (page - 1) * pageSize;
          setData({
            items: all.slice(start, start + pageSize),
            totalCount,
            page,
            pageSize,
            totalPages,
            hasNextPage: page < totalPages,
            hasPreviousPage: page > 1,
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, [filters, isAdminOrAbove]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // User view — card-based
  if (!isAdminOrAbove) {
    return (
      <div className="animate-float-up">
        {loading ? (
          <div className="flex justify-center py-20">
            <Spinner size="lg" />
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="glass flex flex-col items-center justify-center py-16 text-[var(--text3)]">
            <MessageSquare className="w-12 h-12 mb-3 opacity-40" />
            <p className="text-[13px]">Санал хүсэлт илгээгээгүй байна</p>
          </div>
        ) : (
          <div className="flex flex-col gap-[11px]">
            {data.items.map((fb) => (
              <FeedbackCard key={fb.id} fb={fb} />
            ))}

            {data.totalPages > 1 && (
              <Pagination
                page={data.page}
                pageSize={data.pageSize}
                totalCount={data.totalCount}
                totalPages={data.totalPages}
                onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
              />
            )}
          </div>
        )}
      </div>
    );
  }

  // Admin view — summary + filter bar + card list (derived, display-only stats)
  const items = data?.items ?? [];
  const totalCount = data?.totalCount ?? 0;
  const avg = items.length
    ? items.reduce((sum, f) => sum + f.rating, 0) / items.length
    : 0;
  const satisfaction = items.length
    ? Math.round((items.filter((f) => f.rating >= 4).length / items.length) * 100)
    : 0;
  const dist = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: items.filter((f) => f.rating === star).length,
  }));
  const maxDist = Math.max(1, ...dist.map((d) => d.count));
  const hasFilter = Boolean(filters.search) || filters.rating !== undefined;

  const toggleRating = (star: number) =>
    setFilters((f) => ({
      ...f,
      rating: f.rating === star ? undefined : star,
      page: 1,
    }));

  return (
    <div className="animate-float-up">
      {/* Summary */}
      <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-4 mb-[18px]">
        <div className="glass flex flex-col items-center justify-center px-5 py-[22px]">
          <div className="text-[46px] font-extrabold tracking-[-2px] leading-none text-[var(--text)]">
            {avg.toFixed(1)}
          </div>
          <div className="my-2.5 mb-1.5">
            <Stars rating={Math.round(avg)} size={18} />
          </div>
          <div className="text-[12.5px] text-[var(--text3)]">{totalCount} үнэлгээ</div>
          <div className="mt-3.5 pt-3.5 border-t border-[var(--hair2)] w-full text-center">
            <span className="text-[13px] text-[var(--text2)]">
              Сэтгэл ханамж{" "}
              <b className="text-[15px]" style={{ color: "var(--ok)" }}>
                {satisfaction}%
              </b>
            </span>
          </div>
        </div>
        <div className="glass px-[22px] py-5">
          <h3 className="mb-4 text-[14px] font-bold text-[var(--text)]">
            Үнэлгээний хуваарилалт
          </h3>
          <div className="flex flex-col gap-[11px]">
            {dist.map((d) => {
              const active = filters.rating === d.star;
              return (
                <button
                  key={d.star}
                  onClick={() => toggleRating(d.star)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 cursor-pointer transition-colors"
                  style={{
                    background: active
                      ? "color-mix(in srgb, var(--primary) 10%, transparent)"
                      : "transparent",
                  }}
                >
                  <div className="flex items-center gap-[3px] w-[74px] flex-shrink-0">
                    <span className="w-3 text-left text-[13px] font-bold text-[var(--text)]">
                      {d.star}
                    </span>
                    <Star
                      className="w-3.5 h-3.5"
                      style={{ color: "var(--warn)", fill: "var(--warn)" }}
                    />
                  </div>
                  <div className="flex-1 h-2 rounded-full bg-[var(--surface2)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${(d.count / maxDist) * 100}%`,
                        background: "var(--warn)",
                      }}
                    />
                  </div>
                  <span className="w-7 text-right text-[12.5px] font-bold text-[var(--text2)]">
                    {d.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-2 px-[13px] h-10 flex-1 min-w-[240px] max-w-[360px] rounded-xl bg-[var(--surface2)] border border-[var(--hair)]">
          <Search className="w-4 h-4 flex-shrink-0 text-[var(--text3)]" />
          <input
            placeholder="Тикет, нэрээр хайх..."
            value={filters.search || ""}
            onChange={(e) =>
              setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))
            }
            className="flex-1 min-w-0 bg-transparent border-none outline-none text-[13px] text-[var(--text)] placeholder:text-[var(--text3)]"
          />
        </div>
        <div className="flex gap-1.5">
          {[5, 4, 3, 2, 1].map((star) => {
            const active = filters.rating === star;
            return (
              <button
                key={star}
                onClick={() => toggleRating(star)}
                className={`inline-flex items-center gap-1 h-9 px-3 rounded-[10px] text-[12.5px] transition-colors ${
                  active
                    ? "btn-primary-grad font-bold text-[var(--on-primary)]"
                    : "bg-[var(--surface2)] border border-[var(--hair)] font-semibold text-[var(--text2)] hover:bg-[var(--surface3)] hover:text-[var(--text)]"
                }`}
              >
                {star}
                <Star className="w-3 h-3" style={{ fill: "currentColor" }} />
              </button>
            );
          })}
        </div>
        <div className="flex-1" />
        {hasFilter && (
          <button
            onClick={() =>
              setFilters((f) => ({ ...f, search: "", rating: undefined, page: 1 }))
            }
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-[var(--hair)] bg-[var(--surface2)] text-[var(--text2)] text-[12.5px] font-semibold transition-colors hover:bg-[var(--surface3)] hover:text-[var(--text)]"
          >
            <X className="w-3.5 h-3.5" />
            Цэвэрлэх
          </button>
        )}
      </div>

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner size="lg" />
        </div>
      ) : (
        <div className="flex flex-col gap-[11px]">
          {items.map((fb) => (
            <FeedbackCard key={fb.id} fb={fb} />
          ))}
          {items.length === 0 && (
            <div className="glass flex flex-col items-center justify-center py-12 text-[var(--text3)]">
              <MessageSquare className="w-12 h-12 mb-3 opacity-40" />
              <p className="text-[13px]">Санал хүсэлт олдсонгүй</p>
            </div>
          )}
        </div>
      )}

      {/* Pagination */}
      {data && data.totalPages > 1 && (
        <div className="mt-4">
          <Pagination
            page={data.page}
            pageSize={data.pageSize}
            totalCount={data.totalCount}
            totalPages={data.totalPages}
            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
          />
        </div>
      )}

      <div className="mt-3 pl-1 text-[12px] text-[var(--text3)]">
        Нийт {totalCount} санал хүсэлт
      </div>
    </div>
  );
}
