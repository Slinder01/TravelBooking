import type { SessionUser } from "@/types/flights";

export async function accountRequest<T = Record<string, unknown>>(
  path: string,
  method = "GET",
  body?: unknown
): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: "include",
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
