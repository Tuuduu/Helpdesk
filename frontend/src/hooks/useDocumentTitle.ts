"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { getPageMeta } from "@/lib/constants";
import { useBranding } from "@/context/BrandingContext";

/** Апп-аас гарахад (login гэх мэт) сэргээх үндсэн гарчиг */
const FALLBACK_TITLE = "Bishrelt Group - Helpdesk";

/**
 * Browser-ийн tab гарчгийг идэвхтэй хуудсаар динамикаар солино.
 * Жишээ: "Тикетүүд · BISHRELT Helpdesk"
 *
 * Хуудасны нэрийг sidebar/topbar-тай нэг эх сурвалж (PAGE_META)-аас авдаг тул
 * шинэ хуудас нэмэхэд гарчиг автоматаар дагаж өөрчлөгдөнө.
 */
export function useDocumentTitle() {
  const pathname = usePathname();
  const { companyName } = useBranding();

  useEffect(() => {
    const { title } = getPageMeta(pathname);
    const site = companyName ? `${companyName} Helpdesk` : "Helpdesk";

    // getPageMeta танихгүй замд "Helpdesk" буцаадаг — давхардуулахгүй
    document.title = title && title !== "Helpdesk" ? `${title} · ${site}` : site;

    return () => {
      document.title = FALLBACK_TITLE;
    };
  }, [pathname, companyName]);
}
