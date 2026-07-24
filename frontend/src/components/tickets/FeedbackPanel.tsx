"use client";

import { useState, useEffect } from "react";
import { Star, CheckCircle2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { GlassPanel, Button, Textarea } from "@/components/ui";
import type { FeedbackResponse } from "@/types/feedback";
import toast from "react-hot-toast";

export function StarRating({
  value,
  onChange,
  readonly = false,
}: {
  value: number;
  onChange?: (v: number) => void;
  readonly?: boolean;
}) {
  const [hovered, setHovered] = useState(0);
  const active = hovered || value;

  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={readonly}
          onClick={() => !readonly && onChange?.(n)}
          onMouseEnter={() => !readonly && setHovered(n)}
          onMouseLeave={() => !readonly && setHovered(0)}
          className={readonly ? "cursor-default" : "cursor-pointer"}
        >
          <Star
            className="w-8 h-8 transition-colors"
            style={
              n <= active
                ? { color: "var(--warn)", fill: "var(--warn)" }
                : { color: "var(--hair2)", fill: "var(--hair2)" }
            }
          />
        </button>
      ))}
    </div>
  );
}

const RATING_LABELS: Record<number, string> = {
  1: "Маш муу",
  2: "Муу",
  3: "Дундаж",
  4: "Сайн",
  5: "Маш сайн",
};

/**
 * Хаагдсан тикетийн үйлчилгээний үнэлгээ.
 * Аль хэдийн үнэлсэн бол read-only харуулна; үгүй бол зөвхөн тикетийг
 * үүсгэсэн хэрэглэгчид (canRate) форм гарна — роль харгалзахгүй.
 * Дэлгэрэнгүй хуудас болон drawer-т хоёуланд нь ашиглагдана.
 */
export function FeedbackPanel({
  ticketId,
  canRate,
}: {
  ticketId: string;
  canRate: boolean;
}) {
  const [existing, setExisting] = useState<FeedbackResponse | null | undefined>(
    undefined
  );
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // ticketId солигдоход төлөвийг цэвэрлэж дахин ачаална (drawer дахин нээхэд)
    setExisting(undefined);
    setRating(0);
    setComment("");
    api
      .get<FeedbackResponse | null>(`/feedback/ticket/${ticketId}`)
      .then((res) => {
        if (res.success) setExisting(res.data ?? null);
      });
  }, [ticketId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) {
      toast.error("Үнэлгээ өгнө үү");
      return;
    }
    setSubmitting(true);
    const res = await api.post<FeedbackResponse>("/feedback", {
      ticketId,
      rating,
      comment: comment || undefined,
    });
    if (res.success && res.data) {
      setExisting(res.data);
      toast.success("Үнэлгээ амжилттай илгээгдлээ");
    } else {
      toast.error(res.errors?.[0] || res.message || "Алдаа гарлаа");
    }
    setSubmitting(false);
  };

  // Loading
  if (existing === undefined) return null;

  // Аль хэдийн үнэлсэн — read-only
  if (existing !== null) {
    return (
      <GlassPanel>
        <div className="flex items-center gap-2 mb-4">
          <CheckCircle2 className="w-5 h-5 text-[var(--ok)]" />
          <h3 className="text-[14.5px] font-bold text-t1">Таны үнэлгээ</h3>
        </div>
        <div className="flex flex-col items-center gap-3 py-2">
          <StarRating value={existing.rating} readonly />
          <p className="text-[13px] font-semibold text-t2">
            {RATING_LABELS[existing.rating]}
          </p>
          {existing.comment && (
            <p className="text-[13px] text-t3 text-center max-w-md">
              &ldquo;{existing.comment}&rdquo;
            </p>
          )}
          <p className="text-[11px] text-t3">
            {formatDateTime(existing.createdAt)}
          </p>
        </div>
      </GlassPanel>
    );
  }

  // Хараахан үнэлээгүй — зөвхөн тикет үүсгэсэн хэрэглэгчид форм
  if (!canRate) return null;

  return (
    <GlassPanel>
      <h3 className="text-[14.5px] font-bold text-t1 mb-1">
        Үйлчилгээний үнэлгээ
      </h3>
      <p className="text-xs text-t3 mb-5">
        Манай үйлчилгээнд дүгнэлт өгснөөр бид цаашид илүү сайжирч чадна.
      </p>
      <form onSubmit={handleSubmit}>
        <div className="flex flex-col items-center gap-3 mb-5">
          <StarRating value={rating} onChange={setRating} />
          {rating > 0 && (
            <p className="text-[13px] font-semibold text-t2">
              {RATING_LABELS[rating]}
            </p>
          )}
        </div>
        <Textarea
          label="Сэтгэгдэл (заавал биш)"
          placeholder="Үйлчилгээний талаар дэлгэрэнгүй бичнэ үү..."
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={3}
        />
        <div className="mt-4">
          <Button type="submit" loading={submitting} disabled={rating === 0}>
            Үнэлгээ илгээх
          </Button>
        </div>
      </form>
    </GlassPanel>
  );
}
