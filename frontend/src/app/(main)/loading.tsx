/**
 * Route шилжилтийн Suspense boundary.
 *
 * Энэ файл (main)/layout.tsx-ийн children-ийг хүрээлдэг тул sidebar болон
 * topbar байрандаа хэвээр үлдэж, зөвхөн контентын талбар skeleton болно —
 * sidebar дарсан даруйд шууд хариу мэдрэгдэнэ.
 *
 * Санамж: энэ компонент өөрөө хурдан компайл болох ёстой тул ямар ч
 * компонент/icon сан импортлохгүй (зөвхөн global CSS класс + токен).
 */
export default function Loading() {
  return (
    <div className="animate-float-up" aria-busy="true" aria-live="polite">
      {/* Гарчгийн мөр */}
      <div className="flex items-center gap-3 mb-5">
        <Bar w="220px" h="26px" r="9px" />
        <div className="flex-1" />
        <Bar w="120px" h="36px" r="11px" />
      </div>

      {/* Дээд картын эгнээ */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass p-5" style={{ animationDelay: `${i * 45}ms` }}>
            <Bar w="46px" h="46px" r="13px" />
            <div className="mt-4">
              <Bar w="60%" h="13px" r="6px" />
            </div>
            <div className="mt-2.5">
              <Bar w="40%" h="24px" r="7px" />
            </div>
          </div>
        ))}
      </div>

      {/* Үндсэн жагсаалтын хэсэг */}
      <div className="glass p-5" style={{ animationDelay: "180ms" }}>
        <div className="mb-4">
          <Bar w="180px" h="16px" r="7px" />
        </div>
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-3.5">
              <Bar w="42px" h="42px" r="12px" />
              <div className="flex-1 min-w-0">
                <Bar w={`${68 - i * 5}%`} h="13px" r="6px" />
                <div className="mt-2">
                  <Bar w={`${44 - i * 3}%`} h="11px" r="5px" />
                </div>
              </div>
              <Bar w="86px" h="24px" r="999px" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Shimmer-тэй placeholder блок (global keyframes: shimmer-sweep) */
function Bar({ w, h, r }: { w: string; h: string; r: string }) {
  return (
    <div
      style={{
        width: w,
        height: h,
        borderRadius: r,
        background:
          "linear-gradient(90deg, var(--surface2) 25%, var(--shimmer-color) 50%, var(--surface2) 75%)",
        backgroundSize: "200% 100%",
        animation: "shimmer-sweep 1.6s ease-in-out infinite",
      }}
    />
  );
}
