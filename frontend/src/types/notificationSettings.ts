/** Тохиргоо → Мэдэгдэл: Teams групп чат + имэйл мэдэгдлийн тохиргоо */
export interface NotificationSettings {
  /** Teams групп чатын Workflow (webhook) URL — хоосон бол Teams руу илгээхгүй */
  teamsGroupUrl?: string | null;
  teamsNewTicket: boolean;
  teamsUnanswered: boolean;
  teamsServerRoom: boolean;

  /** Имэйлийн ерөнхий унтраалга */
  emailEnabled: boolean;
  /** Нийтлэг мэдэгдэл хүлээн авах хаягууд — хоосон бол бүх админ */
  emailRecipients: string[];
  emailNewTicket: boolean;
  emailServerRoom: boolean;
  /** Хувь хүнд чиглэсэн мэдэгдлийг (хуваарилалт, төлөв...) тухайн хүний имэйл рүү илгээх */
  emailPersonal: boolean;

  /** Шинэ тикет хариугүй үлдвэл сануулах */
  unansweredEnabled: boolean;
  unansweredMinutes: number;
  /** Сануулга авах хаягууд — хоосон бол emailRecipients */
  unansweredRecipients: string[];

  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface EmailChannelInfo {
  /** Серверт имэйл илгээх суваг (Graph/SMTP) тохируулагдсан эсэх */
  configured: boolean;
  provider?: string | null;
  /** Илгээгч хаяг */
  sender?: string | null;
}

export interface NotificationSettingsResponse {
  settings: NotificationSettings;
  emailChannel: EmailChannelInfo;
  /** Хүлээн авагч заагаагүй үед имэйл очих хаягууд (идэвхтэй админууд) */
  defaultRecipients: string[];
}

export interface ChannelSendResult {
  ok: boolean;
  detail?: string | null;
}
