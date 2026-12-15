import {
  LayoutDashboard,
  PlusCircle,
  Ticket,
  Users,
  FileBarChart,
  MessageSquare,
  Info,
  UserCircle,
  Settings,
  Monitor,
  ArrowLeftRight,
  Wrench,
  BookUser,
  Megaphone,
  Bell,
  Thermometer,
  type LucideIcon,
} from "lucide-react";

// ── Roles ──
export type UserRole =
  | "SuperAdmin"
  | "Admin"
  | "User"
  | "ITStorekeeper"
  | "Accountant"
  | "HRManager";

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  SuperAdmin: "Супер админ",
  Admin: "Админ",
  User: "Хэрэглэгч",
  ITStorekeeper: "МТ инженер",
  Accountant: "Нягтлан бодогч",
  HRManager: "Хүний нөөцийн менежер",
};

// ── Ticket Status ──
export type TicketStatus = "New" | "Accepted" | "InProgress" | "Closed";

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  New: "Шинэ",
  Accepted: "Хүлээн авсан",
  InProgress: "Шийдвэрлэж байна",
  Closed: "Хаагдсан",
};

export const TICKET_STATUS_COLORS: Record<TicketStatus, string> = {
  New: "bg-blue-50 text-blue-700 border-blue-200",
  Accepted: "bg-amber-50 text-amber-700 border-amber-200",
  InProgress: "bg-purple-50 text-purple-700 border-purple-200",
  Closed: "bg-green-50 text-green-700 border-green-200",
};

// ── Ticket Priority ──
export type TicketPriority = "Low" | "Medium" | "High" | "Urgent";

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  Low: "Бага",
  Medium: "Дунд",
  High: "Өндөр",
  Urgent: "Яаралтай",
};

export const TICKET_PRIORITY_COLORS: Record<TicketPriority, string> = {
  Low: "bg-gray-50 text-gray-600 border-gray-200",
  Medium: "bg-yellow-50 text-yellow-700 border-yellow-200",
  High: "bg-orange-50 text-orange-700 border-orange-200",
  Urgent: "bg-red-50 text-red-700 border-red-200",
};

// ── Computer Status ──
export type ComputerStatus = "Active" | "InRepair" | "InTransfer" | "Retired";

export const COMPUTER_STATUS_LABELS: Record<ComputerStatus, string> = {
  Active: "Идэвхтэй",
  InRepair: "Засварт",
  InTransfer: "Шилжиж буй",
  Retired: "Хасагдсан",
};

export const COMPUTER_STATUS_COLORS: Record<ComputerStatus, string> = {
  Active: "bg-green-50 text-green-700 border-green-200",
  InRepair: "bg-amber-50 text-amber-700 border-amber-200",
  InTransfer: "bg-purple-50 text-purple-700 border-purple-200",
  Retired: "bg-gray-50 text-gray-600 border-gray-200",
};

// ── Computer Kind ──
export type ComputerKind = "Desktop" | "Laptop";

export const COMPUTER_KIND_LABELS: Record<ComputerKind, string> = {
  Desktop: "Суурин",
  Laptop: "Зөөврийн",
};

export const COMPUTER_KIND_COLORS: Record<ComputerKind, string> = {
  Desktop: "bg-blue-50 text-blue-700 border-blue-200",
  Laptop: "bg-purple-50 text-purple-700 border-purple-200",
};

// ── Storage Type ──
export type StorageType = "HDD" | "SSD" | "M2";

export const STORAGE_TYPE_LABELS: Record<StorageType, string> = {
  HDD: "HDD",
  SSD: "SSD",
  M2: "M.2 NVMe",
};

// ── MAC Address Type ──
export type MacAddressType = "Lan" | "Wifi" | "Bluetooth" | "Other";

export const MAC_TYPE_LABELS: Record<MacAddressType, string> = {
  Lan: "LAN",
  Wifi: "Wi-Fi",
  Bluetooth: "Bluetooth",
  Other: "Бусад",
};

export const MAC_TYPE_COLORS: Record<MacAddressType, string> = {
  Lan: "bg-blue-50 text-blue-700 border-blue-200",
  Wifi: "bg-green-50 text-green-700 border-green-200",
  Bluetooth: "bg-purple-50 text-purple-700 border-purple-200",
  Other: "bg-gray-50 text-gray-600 border-gray-200",
};

// ── Transfer Request Status ──
export type TransferRequestStatus =
  | "PendingApproval"
  | "PendingReceiver"
  | "Approved"
  | "Rejected"
  | "Cancelled";

export const TRANSFER_STATUS_LABELS: Record<TransferRequestStatus, string> = {
  PendingApproval: "Зөвшөөрөл хүлээж буй",
  PendingReceiver: "Хүлээн авагч хүлээж буй",
  Approved: "Батлагдсан",
  Rejected: "Татгалзсан",
  Cancelled: "Цуцлагдсан",
};

export const TRANSFER_STATUS_COLORS: Record<TransferRequestStatus, string> = {
  PendingApproval: "bg-amber-50 text-amber-700 border-amber-200",
  PendingReceiver: "bg-blue-50 text-blue-700 border-blue-200",
  Approved: "bg-green-50 text-green-700 border-green-200",
  Rejected: "bg-red-50 text-red-700 border-red-200",
  Cancelled: "bg-gray-50 text-gray-600 border-gray-200",
};

// ── Call Type ──
export type CallType = "PhoneCall" | "Email" | "WalkIn" | "Remote";

export const CALL_TYPE_LABELS: Record<CallType, string> = {
  PhoneCall: "Утасны дуудлага",
  Email: "Имэйл",
  WalkIn: "Биечлэн",
  Remote: "Зайнаас",
};

// ── Navigation ──
/** SuperAdmin-аас хэрэглэгч бүрт олгодог эрхийн флагууд (AuthUser талбарууд) */
export type PermissionKey =
  | "canAddComputers"
  | "canViewReports"
  | "canViewVendors";

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  roles: UserRole[];
  /** Байвал: SuperAdmin эсвэл энэ флаг олгогдсон хэрэглэгчид л харагдана */
  permission?: PermissionKey;
}

export interface NavSection {
  label: string;
  paths: string[];
}

/** Дизайны дагуу sidebar nav-ийн хэсэгчилсэн бүлэглэл (Х→CSS-ээр том үсэг) */
export const SIDEBAR_SECTIONS: NavSection[] = [
  {
    label: "Үндсэн",
    paths: ["/dashboard", "/server-room"],
  },
  {
    label: "Дуудлага",
    paths: ["/tickets", "/feedback"],
  },
  {
    label: "Хөрөнгө",
    paths: ["/computers", "/my-computers", "/transfers", "/processes", "/vendors"],
  },
  {
    label: "Удирдлага",
    paths: ["/users", "/reports", "/notifications", "/announcements", "/settings", "/about"],
  },
];

/** Topbar-т харуулах хуудасны гарчиг, тайлбар (дизайн: topbar-т title/desc) */
export const PAGE_META: { prefix: string; title: string; desc: string }[] = [
  { prefix: "/dashboard", title: "Хянах самбар", desc: "Системийн ерөнхий үзүүлэлтүүд" },
  { prefix: "/server-room", title: "Серверийн өрөө", desc: "Температур, чийгшлийн хяналт ба тайлан" },
  { prefix: "/tickets/create", title: "Тикет үүсгэх", desc: "Шинэ хүсэлт бүртгэх" },
  { prefix: "/tickets", title: "Тикетүүд", desc: "Дуудлага, хүсэлтийн жагсаалт" },
  { prefix: "/users", title: "Хэрэглэгчид", desc: "Системийн хэрэглэгчдийн удирдлага" },
  { prefix: "/computers", title: "Компьютер хөрөнгө", desc: "Нөөц ба хуваарилалтын удирдлага" },
  { prefix: "/my-computers", title: "Миний компьютер", desc: "Танд бүртгэлтэй төхөөрөмжүүд" },
  { prefix: "/transfers", title: "Шилжүүлэг", desc: "Компьютер шилжүүлгийн хүсэлтүүд" },
  { prefix: "/processes", title: "Засвар & Акт", desc: "Засвар, актлах процессууд" },
  { prefix: "/reports", title: "Тайлан", desc: "Тайлан гаргах, экспортлох" },
  { prefix: "/feedback", title: "Санал хүсэлт", desc: "Хэрэглэгчдийн санал, үнэлгээ" },
  { prefix: "/vendors", title: "Харилцагч лавлах", desc: "Гадны харилцагчдын жагсаалт" },
  { prefix: "/notifications", title: "Мэдэгдэл", desc: "Танд ирсэн бүх мэдэгдэл" },
  { prefix: "/announcements", title: "Зарлал", desc: "Нэвтрэх хуудасны зарлалын удирдлага" },
  { prefix: "/settings", title: "Тохиргоо", desc: "Системийн тохиргоо" },
  { prefix: "/about", title: "Тухай", desc: "Системийн танилцуулга" },
  { prefix: "/profile", title: "Профайл", desc: "Хувийн мэдээлэл" },
];

export function getPageMeta(pathname: string): { title: string; desc: string } {
  // Урт prefix эхэлж таарна (/tickets/create нь /tickets-ээс өмнө)
  const sorted = [...PAGE_META].sort((a, b) => b.prefix.length - a.prefix.length);
  const hit = sorted.find(
    (m) => pathname === m.prefix || pathname.startsWith(m.prefix + "/")
  );
  return hit ?? { title: "Helpdesk", desc: "" };
}

export const SIDEBAR_NAV: NavItem[] = [
  {
    label: "Хянах самбар",
    path: "/dashboard",
    icon: LayoutDashboard,
    roles: ["SuperAdmin", "Admin"],
  },
  {
    // Агааржуулагчийн одоогийн төлөв + температур/чийгшлийн тайлан
    label: "Серверийн өрөө",
    path: "/server-room",
    icon: Thermometer,
    roles: ["SuperAdmin", "Admin"],
  },
  {
    label: "Тикет үүсгэх",
    path: "/tickets/create",
    icon: PlusCircle,
    roles: ["SuperAdmin", "Admin", "User", "ITStorekeeper", "Accountant", "HRManager"],
  },
  {
    label: "Тикет",
    path: "/tickets",
    icon: Ticket,
    roles: ["SuperAdmin", "Admin"],
  },
  {
    label: "Тикет",
    path: "/tickets",
    icon: Ticket,
    roles: ["User", "ITStorekeeper", "Accountant", "HRManager"],
  },
  {
    label: "Хэрэглэгчид",
    path: "/users",
    icon: Users,
    roles: ["SuperAdmin", "Admin"],
  },
  {
    // Admin/нярав — компьютерийн бүрэн бүртгэл
    label: "Компьютер",
    path: "/computers",
    icon: Monitor,
    roles: ["SuperAdmin", "Admin", "ITStorekeeper", "Accountant", "HRManager"],
  },
  {
    // Энгийн хэрэглэгч — өөрийн компьютер (дизайны дагуу ганц "Компьютер" item)
    label: "Компьютер",
    path: "/my-computers",
    icon: Monitor,
    roles: ["User"],
  },
  {
    label: "Шилжүүлэг",
    path: "/transfers",
    icon: ArrowLeftRight,
    roles: ["SuperAdmin", "ITStorekeeper", "User", "Admin", "Accountant", "HRManager"],
  },
  {
    label: "Засвар & Акт",
    path: "/processes",
    icon: Wrench,
    roles: ["SuperAdmin", "ITStorekeeper", "User", "Admin", "Accountant", "HRManager"],
  },
  {
    label: "Тайлан",
    path: "/reports",
    icon: FileBarChart,
    roles: ["SuperAdmin", "Admin", "Accountant", "HRManager"],
    permission: "canViewReports",
  },
  {
    label: "Санал хүсэлт",
    path: "/feedback",
    icon: MessageSquare,
    roles: ["SuperAdmin", "Admin", "User", "ITStorekeeper", "Accountant", "HRManager"],
  },
  {
    label: "Харилцагч лавлах",
    path: "/vendors",
    icon: BookUser,
    roles: ["SuperAdmin", "Admin", "Accountant", "HRManager"],
    permission: "canViewVendors",
  },
  {
    // Танд ирсэн мэдэгдлийн inbox — бүх рольд
    label: "Мэдэгдэл",
    path: "/notifications",
    icon: Bell,
    roles: ["SuperAdmin", "Admin", "User", "ITStorekeeper", "Accountant", "HRManager"],
  },
  {
    label: "Зарлал",
    path: "/announcements",
    icon: Megaphone,
    roles: ["SuperAdmin", "Admin"],
  },
  {
    label: "Тохиргоо",
    path: "/settings",
    icon: Settings,
    roles: ["SuperAdmin", "Admin"],
  },
  {
    label: "Тухай",
    path: "/about",
    icon: Info,
    roles: ["SuperAdmin", "Admin", "User", "ITStorekeeper", "Accountant", "HRManager"],
  },
  {
    label: "Профайл",
    path: "/profile",
    icon: UserCircle,
    roles: ["SuperAdmin", "Admin", "User", "ITStorekeeper", "Accountant", "HRManager"],
  },
];

// ── Period Filters ──
export const PERIOD_OPTIONS = [
  { value: "today", label: "Өнөөдөр" },
  { value: "week", label: "7 хоног" },
  { value: "month", label: "Сар" },
  { value: "year", label: "Жил" },
] as const;
