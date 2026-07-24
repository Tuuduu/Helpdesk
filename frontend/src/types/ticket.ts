import type { TicketStatus, TicketPriority } from "@/lib/constants";
import type { PagedRequest } from "./api";

export interface CreateTicketRequest {
  callType: string;
  companyId: string;
  fullName: string;
  position?: string;
  department?: string;
  computerNumber?: string;
  title: string;
  description: string;
  phoneNumber: string;
  isGuest: boolean;
}

export interface UpdateTicketStatusRequest {
  newStatus: TicketStatus;
  note?: string;
}

export interface AssignTicketRequest {
  assignToId: string;
}

export interface TicketListItem {
  id: string;
  ticketNumber: string;
  title: string;
  /** Жагсаалтын мөрөнд гарчгийн ард харагдах тайлбар (дизайн) */
  description: string;
  companyName: string;
  fullName: string;
  status: TicketStatus;
  priority: TicketPriority;
  assignedToName?: string;
  createdAt: string;
}

export interface TicketResponse extends TicketListItem {
  callType: string;
  phoneNumber: string;
  position?: string;
  department?: string;
  computerNumber?: string;
  isGuest: boolean;
  /** Тикет үүсгэсэн хэрэглэгчийн id — үнэлгээ өгөх эрхийг тодорхойлно */
  requestedById?: string;
  assignedToId?: string;
  closedByName?: string;
  closedAt?: string;
  history: TicketHistoryItem[];
}

export interface TicketHistoryItem {
  id: string;
  action: string;
  fromValue?: string;
  toValue?: string;
  performedByName: string;
  note?: string;
  createdAt: string;
}

export interface TicketFilterRequest extends PagedRequest {
  status?: TicketStatus;
  companyId?: string;
  assignedToId?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}
