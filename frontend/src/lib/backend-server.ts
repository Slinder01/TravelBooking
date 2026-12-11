import { cookies } from "next/headers";

export const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:3001";

export type ServerResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message?: string };   // status 0 = backend unreachable

/** Dynamic, per-user GET: forwards the httpOnly auth cookie to the NestJS backend. */
export async function privateGet<T>(path: string): Promise<ServerResult<T>> {
  const cookieHeader = (await cookies()).toString();
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      headers: { Accept: "application/json", ...(cookieHeader ? { Cookie: cookieHeader } : {}) },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      const raw = body?.message;
      return { ok: false, status: res.status, message: Array.isArray(raw) ? raw.join(". ") : raw };
    }
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}
