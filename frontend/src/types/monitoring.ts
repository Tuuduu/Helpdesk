/**
 * SensorFault — агааржуулагчтай холбогдсон ч түүний мэдрэгч алдааны код
 * (-999) эсвэл боломжгүй утга өгч байна (датчик салсан/гэмтсэн).
 */
export type AcState = "Ok" | "Alert" | "Offline" | "Unknown" | "SensorFault";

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
  /** Мэдрэгч алдаатай бол null */
  temperatureC?: number | null;
  /** Мэдрэгч алдаатай бол null */
  humidityPercent?: number | null;
  /** Температурын мэдрэгчийн алдааны тайлбар (хэвийн бол null) */
  temperatureFault?: string | null;
  /** Чийгшлийн мэдрэгчийн алдааны тайлбар (хэвийн бол null) */
  humidityFault?: string | null;
  /** Сүүлийн АМЖИЛТТАЙ уншилт (ISO, UTC) */
  readAt?: string | null;
  /** Сүүлийн оролдлого — амжилтгүй ч гэсэн (ISO, UTC) */
  lastAttemptAt?: string | null;
  error?: string | null;
  consecutiveFailures: number;
  issues: string[];
  thresholds: AcThresholds;
  /** Хязгаарыг SuperAdmin гараар тохируулсан эсэх (false бол анхдагч) */
  thresholdsCustom?: boolean;
  /** Хязгаарыг хэн, хэзээ (ISO, UTC) өөрчилсөн */
  thresholdsUpdatedBy?: string | null;
  thresholdsUpdatedAt?: string | null;
  rawRegisters?: number[] | null;
  /** SuperAdmin мэдэгдлийг (бүх админд) түр унтраасан эсэх */
  alertsMuted?: boolean;
  /** Хэзээ хүртэл (ISO, UTC). alertsMuted=true үед null бол гараар асаах хүртэл */
  alertsMutedUntil?: string | null;
  /** Хэн унтраасан */
  alertsMutedBy?: string | null;
}

// ── Температур/чийгшлийн тайлан ──────────────────────────────────

export interface AcReportStats {
  /** Уншилтын (оролдлогын) тоо */
  samples: number;
  tempMin?: number | null;
  tempAvg?: number | null;
  tempMax?: number | null;
  humidityMin?: number | null;
  humidityAvg?: number | null;
  humidityMax?: number | null;
  okSamples: number;
  alertSamples: number;
  sensorFaultSamples: number;
  offlineSamples: number;
}

export interface AcReportSummary extends AcReportStats {
  firstReadAt?: string | null;
  lastReadAt?: string | null;
}

export interface AcReportPoint extends AcReportStats {
  /** Нэгтгэсэн хугацааны эхлэл (ISO, UTC) */
  time: string;
}

export interface AcReportDay extends AcReportStats {
  /** Орон нутгийн өдөр (yyyy-MM-dd) */
  date: string;
}

export interface AcReportResponse {
  from: string;
  to: string;
  timeZone: string;
  /** Графикийн нэг цэгт нэгтгэсэн хугацаа (минут) */
  bucketMinutes: number;
  summary: AcReportSummary;
  thresholds: AcThresholds;
  series: AcReportPoint[];
  daily: AcReportDay[];
}
