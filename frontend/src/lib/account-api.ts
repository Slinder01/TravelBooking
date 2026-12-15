import { fetchWithSession } from "@/lib/session-refresh";
import type { SessionUser } from "@/types/flights";

export async function accountRequest<T = Record<string, unknown>>(
  path: string,
  method = "GET",
  body?: unknown
): Promise<T> {
  const response = await fetchWithSession(path, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const errPayload = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    throw new Error(
      Array.isArray(errPayload.message)
        ? errPayload.message.join(". ")
        : errPayload.message || "Request failed. Please try again."
    );
  }
  return (await response.json().catch(() => ({}))) as T;
}

export function fetchMyProfile(): Promise<SessionUser> {
  return accountRequest<SessionUser>("/api/users/me");
}

export function updateAccountProfile(updates: {
  name?: string;
  phone?: string;
  preferredCurrency?: string;
}): Promise<{ message?: string; user?: SessionUser }> {
  return accountRequest<{ message?: string; user?: SessionUser }>(
    "/api/users/me",
    "PATCH",
    updates
  );
}
