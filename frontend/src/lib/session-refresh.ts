/**
 * Access tokens live 15 minutes; the refresh token (7 days) is an httpOnly cookie scoped to
 * /api/auth, so renewal must happen from the browser. The backend rotates both tokens on every
 * refresh, so concurrent 401s share one in-flight refresh instead of racing each other.
 */
let inFlight: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  inFlight ??= fetch("/api/auth/refresh", {
    method: "POST",
    credentials: "include",
    headers: { Accept: "application/json" },
  })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      // Let later expiries trigger a new refresh.
      setTimeout(() => (inFlight = null), 0);
    });
  return inFlight;
}

/** fetch() that renews the session once and retries when the access token has expired. */
export async function fetchWithSession(input: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, { ...init, credentials: "include" });
  if (res.status !== 401 || input.startsWith("/api/auth/")) return res;
  const renewed = await refreshSession();
  return renewed ? fetch(input, { ...init, credentials: "include" }) : res;
}
