"use client";

import { useEffect, useState } from "react";

/**
 * Утгыг сааталтайгаар буцаана — хайлтын талбарт үсэг бүрээр API дуудахаас
 * сэргийлнэ. Хэрэглэгч бичихээ зогсоод `delay` мс өнгөрмөгц шинэ утга гарна.
 */
export function useDebounced<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);

  return debounced;
}
