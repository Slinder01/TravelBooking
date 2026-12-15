import { refreshSession } from "@/lib/session-refresh";
import { SessionUser } from "@/types/flights";

const SESSION_HINT_KEY = "voya_session_hint";

function hasSessionHint(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

export function markSessionHint(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_HINT_KEY, "1");
  } catch {
    // ignore storage errors
  }
}

export function clearSessionHint(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // ignore storage errors
  }
}

async function querySession(): Promise<SessionUser | null> {
  const res = await fetch("/api/session", {
    method: "GET",
    headers: { Accept: "application/json" },
    credentials: "include",
  });

  if (!res.ok) {
    return null;
  }

  const payload = await res.json();
  const data = payload?.user;
  if (!data || !data.id || !data.role) {
    return null;
  }

  return {
    id: String(data.id),
    name: String(data.name || "Traveler"),
    email: String(data.email || ""),
    role: data.role,
    phone: data.phone,
    preferredCurrency: data.preferredCurrency,
    mustChangePassword: data.mustChangePassword,
    emailVerified:
      typeof data.emailVerified === "boolean" ? data.emailVerified : undefined,
    airlineId: data.airlineId,
    hotelId: data.hotelId,
  };
}

export async function fetchCurrentUser(): Promise<SessionUser | null> {
  try {
    const user = await querySession();
    if (user) {
      markSessionHint();
      return user;
    }

    if (!hasSessionHint()) {
      return null;
    }

    const renewed = await refreshSession();
    if (!renewed) {
      clearSessionHint();
      return null;
    }

    const refreshedUser = await querySession();
    if (refreshedUser) {
      markSessionHint();
    } else {
      clearSessionHint();
    }
    return refreshedUser;
  } catch {
    return null;
  }
}

export async function logoutCurrentUser(): Promise<boolean> {
  clearSessionHint();
  try {
    const res = await fetch("/api/auth/logout", {
      method: "POST",
      headers: { Accept: "application/json" },
      credentials: "include",
    });
    return res.ok;
  } catch {
    return false;
  }
}
