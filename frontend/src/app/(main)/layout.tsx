"use client";

import { cn } from "@/lib/utils";
import { SidebarProvider, useSidebar } from "@/context/SidebarContext";
import { ProfileModalProvider } from "@/context/ProfileModalContext";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { MobileNav } from "@/components/layout/MobileNav";
import { Spinner } from "@/components/ui";
import { useNotificationSound } from "@/hooks/useNotificationSound";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

function MainLayoutContent({ children }: { children: React.ReactNode }) {
  const { isCollapsed } = useSidebar();
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  // Шинэ мэдэгдэл (шинэ тикет орсныг оруулаад) ирэхэд iPhone-маягийн дуут дохио
  useNotificationSound();
  // Browser tab-ийн гарчгийг идэвхтэй хуудсаар солино
  useDocumentTitle();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-base">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) {
    router.push("/login");
    return null;
  }

  return (
    <ProfileModalProvider>
      <div
        className="flex h-screen overflow-hidden relative"
        style={{
          background:
            "radial-gradient(135% 120% at 8% -8%, var(--bg2), var(--bg1) 52%, var(--bg3))",
        }}
      >
      {/* Ambient glow blobs (дизайн) — дээд нь намуухан амьсгална */}
      <div
        className="fixed pointer-events-none z-0 app-anim-bg"
        style={{
          top: -180,
          left: 200,
          width: 520,
          height: 520,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--primary) 26%, transparent), transparent 68%)",
          filter: "blur(40px)",
          animation: "glowPulse 9s ease-in-out infinite",
        }}
      />
      <div
        className="fixed pointer-events-none z-0"
        style={{
          bottom: -220,
          right: -80,
          width: 560,
          height: 560,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, color-mix(in srgb, var(--violet) 20%, transparent), transparent 70%)",
          filter: "blur(50px)",
        }}
      />

      {/* Амьд торон дэвсгэр (login-тэй ижил) — theme-aware шугам:
          гэрэл дэвсгэр дээр бараан, харанхуй дээр цайвар. Намуухан диагональ
          хөдөлгөөн + гэрэлтэлтийн амьсгал; контентын ард (z-0) байрлана. */}
      <div
        className="fixed inset-0 pointer-events-none z-0 app-anim-bg"
        style={{
          // reduced-motion үед хөдөлгөөнгүй үлдэхэд зориулсан base opacity
          opacity: 0.4,
          backgroundImage:
            "linear-gradient(color-mix(in srgb, var(--text) 6%, transparent) 1px, transparent 1px),linear-gradient(90deg, color-mix(in srgb, var(--text) 6%, transparent) 1px, transparent 1px)",
          backgroundSize: "54px 54px",
          backgroundPosition: "0 0, 0 0",
          maskImage:
            "radial-gradient(120% 120% at 50% 0%, #000, transparent 78%)",
          WebkitMaskImage:
            "radial-gradient(120% 120% at 50% 0%, #000, transparent 78%)",
          animation:
            "gridDrift 20s linear infinite, gridBreathe 9s ease-in-out infinite",
        }}
      />

      <Sidebar />
      <MobileNav />
      <main
        className={cn(
          // min-w-0: өргөн хүснэгттэй хуудас гар утсан дээр дэлгэцээс хэтэрч
          // тасрахгүй — хүснэгт өөрийн хүрээндээ хөндлөн гүйлгэгдэнэ
          "flex-1 min-w-0 flex flex-col h-screen transition-all duration-300 relative z-[2]",
          "md:ml-20",
          isCollapsed ? "lg:ml-20" : "lg:ml-64"
        )}
      >
        {/* Гүйлгэх талбар — Topbar нь ЭНЭ дотор sticky тул контент түүний
            доор гүйж, backdrop-blur (шилэн эффект) харагдана */}
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          <Topbar />
          <div className="px-7 pt-6 pb-16">
            <div className="max-w-[1320px] mx-auto">{children}</div>
          </div>
        </div>
      </main>
      </div>
    </ProfileModalProvider>
  );
}

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <MainLayoutContent>{children}</MainLayoutContent>
    </SidebarProvider>
  );
}
