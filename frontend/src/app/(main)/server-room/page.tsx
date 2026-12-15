"use client";

import { RoleGuard } from "@/components/shared/RoleGuard";
import { AcStatusCard } from "@/components/monitoring/AcStatusCard";
import { AcReportPanel } from "@/components/monitoring/AcReportPanel";

/**
 * Серверийн өрөө: агааржуулагчийн одоогийн төлөв + температур/чийгшлийн
 * тайлан (хугацаагаар, график, өдөр тутмын хүснэгт, Excel).
 */
export default function ServerRoomPage() {
  return (
    <RoleGuard roles={["SuperAdmin", "Admin"]}>
      <div className="animate-float-up">
        <div className="mb-5">
          <AcStatusCard showReportLink={false} />
        </div>
        <AcReportPanel />
      </div>
    </RoleGuard>
  );
}
