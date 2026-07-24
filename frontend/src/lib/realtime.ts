"use client";

import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from "@microsoft/signalr";
import { getAccessToken } from "./api";

/**
 * SignalR бодит цагийн холболт (singleton).
 * Backend-ийн /hubs/events hub-т холбогдож, серверийн push event-үүдийг
 * сонсогчдод түгээнэ. Polling-ийн оронд ашиглана.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || "/api";
// "/api"-г тайрч hub-ийн суурь хаяг гаргана (http://localhost:5050)
const HUB_URL = API_URL.replace(/\/api\/?$/, "") + "/hubs/events";

let connection: HubConnection | null = null;
let startPromise: Promise<void> | null = null;

/** Event бүрийн сонсогчид (нэг event-д олон компонент бүртгүүлж болно) */
type RealtimeHandler = (...args: unknown[]) => void;
const listeners = new Map<string, Set<RealtimeHandler>>();

function getConnection(): HubConnection {
  if (connection) return connection;

  connection = new HubConnectionBuilder()
    .withUrl(HUB_URL, {
      accessTokenFactory: () => getAccessToken() ?? "",
    })
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(LogLevel.Warning)
    .build();

  return connection;
}

async function ensureStarted(): Promise<void> {
  const conn = getConnection();
  if (conn.state === HubConnectionState.Connected) return;
  if (!startPromise) {
    startPromise = conn.start().catch((err) => {
      // Холболт амжилтгүй — дараагийн subscribe дээр дахин оролдоно
      startPromise = null;
      console.warn("SignalR холболт амжилтгүй:", err?.message ?? err);
    }) as Promise<void>;
  }
  return startPromise;
}

/**
 * Серверийн event-д бүртгүүлнэ. Буцаах функц нь бүртгэлийг цуцална.
 * Хэрэглээ: useEffect(() => subscribeRealtime("tickets-changed", refetch), [refetch])
 */
export function subscribeRealtime(
  event: string,
  handler: RealtimeHandler
): () => void {
  const conn = getConnection();

  if (!listeners.has(event)) {
    listeners.set(event, new Set());
    // Нэг event-д hub-ийн ганц handler — бүх сонсогчдод (event arg-тай нь) түгээнэ
    conn.on(event, (...args: unknown[]) => {
      listeners.get(event)?.forEach((h) => {
        try {
          h(...args);
        } catch {
          /* сонсогчийн алдаа бусдад нөлөөлөхгүй */
        }
      });
    });
  }
  listeners.get(event)!.add(handler);

  void ensureStarted();

  return () => {
    listeners.get(event)?.delete(handler);
  };
}

/** Logout үед холболтыг хаана */
export async function stopRealtime(): Promise<void> {
  if (connection) {
    try {
      await connection.stop();
    } catch {
      /* ignore */
    }
    connection = null;
    startPromise = null;
    listeners.clear();
  }
}
