import { SessionUser } from "@/types/flights";

export async function fetchCurrentUser(): Promise<SessionUser | null> {
  try {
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
  } catch {
    return null;
  }
}

export async function logoutCurrentUser(): Promise<boolean> {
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
