/**
 * Configurable API endpoint helper for Safar.
 *
 * - Set `VITE_API_BASE_URL` (e.g. "https://safar-api.example.com") when hosting the
 *   frontend separately from the Express backend (such as GitHub Pages).
 * - Leave unset for same-origin deployments (AI Studio, local dev, full-stack Node host).
 * - On static `*.github.io` hosts without `VITE_API_BASE_URL`, returns `null` so the app
 *   uses built-in client-side fallbacks immediately with zero 404 console noise.
 */
export function getApiBaseUrl(): string | null {
  const configured =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env?.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim().replace(/\/+$/, '')
      : '';

  if (configured) {
    // Reject non-http(s) protocols defensively
    if (/^https?:\/\//i.test(configured)) {
      return configured;
    }
    return null;
  }

  if (
    typeof window !== 'undefined' &&
    (window.location.hostname.endsWith('.github.io') ||
      window.location.hostname.endsWith('.vercel.app'))
  ) {
    return null;
  }

  // Same-origin relative path
  return '';
}

export async function fetchApiJson(
  path: string,
  body: Record<string, unknown>,
  timeoutMs = 10000
): Promise<{ ok: boolean; data: Record<string, unknown> | null }> {
  const baseUrl = getApiBaseUrl();
  if (baseUrl === null) {
    return { ok: false, data: null };
  }

  const controller = new AbortController();
  const timer =
    typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), timeoutMs)
      : null;

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    if (!text) return { ok: res.ok, data: null };
    try {
      const parsed = JSON.parse(text) as unknown;
      return {
        ok: res.ok,
        data:
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : null,
      };
    } catch {
      return { ok: false, data: null };
    }
  } catch {
    return { ok: false, data: null };
  } finally {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
  }
}
