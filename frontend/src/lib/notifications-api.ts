import { fetchWithSession } from "@/lib/session-refresh";

export type NotificationKind =
  | "BOOKING_CONFIRMED"
  | "CANCELLATION_REFUND"
  | "FLIGHT_SCHEDULE_CHANGE"
  | "ACCOUNT_OR_PROVIDER_SUSPENSION";

export interface NotificationItem {
  _id: string;
  userId: string;
  type: NotificationKind;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
  linkUrl?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface NotificationsFeedResponse {
  items: NotificationItem[];
  unreadCount: number;
}

async function requestNotifications<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithSession(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...init?.headers,
    },
  });

  if (!res.ok) {
    throw new Error(`Notifications request failed (${res.status})`);
  }

  return res.json() as Promise<T>;
}

export function fetchNotifications(limit = 20): Promise<NotificationsFeedResponse> {
  return requestNotifications<NotificationsFeedResponse>(
    `/api/notifications?limit=${limit}`,
    { method: "GET" }
  );
}

export function markNotificationRead(id: string): Promise<NotificationItem> {
  return requestNotifications<NotificationItem>(`/api/notifications/${id}/read`, {
    method: "PATCH",
  });
}

export function markAllNotificationsRead(): Promise<{ modifiedCount: number }> {
  return requestNotifications<{ modifiedCount: number }>(
    "/api/notifications/read-all",
    { method: "PATCH" }
  );
}
