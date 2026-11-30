import type { InitialPageData } from '../../shared/types';

declare global {
  interface Window {
    __INITIAL_DATA__?: InitialPageData;
  }
}

export function consumeInitialData(): InitialPageData | null {
  if (typeof window === 'undefined' || !window.__INITIAL_DATA__) return null;
  return window.__INITIAL_DATA__;
}

export class ApiError extends Error {
  status: number;
  payload: Record<string, unknown> | null;

  constructor(message: string, status: number, payload: Record<string, unknown> | null = null) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : null;

  if (!res.ok) {
    const msg =
      (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null) || `请求失败 (${res.status})`;
    throw new ApiError(msg, res.status, data as Record<string, unknown> | null);
  }

  return data as T;
}
