export type AcState = "Ok" | "Alert" | "Offline" | "Unknown";

export interface AcThresholds {
  tempMin: number;
  tempMax: number;
  humidityMin: number;
  humidityMax: number;
}

export interface AcStatusResponse {
  /** Мониторинг тохируулагдсан эсэх — false бол UI огт харуулахгүй */
  configured: boolean;
  state: AcState;
  temperatureC?: number | null;
  humidityPercent?: number | null;
  /** Сүүлийн АМЖИЛТТАЙ уншилт (ISO, UTC) */
  readAt?: string | null;
  /** Сүүлийн оролдлого — амжилтгүй ч гэсэн (ISO, UTC) */
  lastAttemptAt?: string | null;
  error?: string | null;
  consecutiveFailures: number;
  issues: string[];
  thresholds: AcThresholds;
  rawRegisters?: number[] | null;
}
