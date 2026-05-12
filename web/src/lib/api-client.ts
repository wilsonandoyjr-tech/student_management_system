import { ZodError, type ZodType } from 'zod';
import { env } from '@/config/env';
import { useAuthStore } from '@/store/auth-store';
import { tokenPairSchema } from '@/features/auth/schemas';
import type { ApiErrorResponse } from '@/types/api';
import { ApiError } from './api-error';
import { authStorage } from './auth-storage';
 
type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
 
type QueryValue = string | number | boolean | null | undefined;
 
export interface RequestConfig<T> {
  path: string;
  method?: HttpMethod;
  body?: unknown;
  query?: Record<string, QueryValue>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  // Zod schema used to validate + type the response body. Required so callers
  // never deal with `unknown`. Use `z.void()` for 204 endpoints.
  schema: ZodType<T>;
  // Skip the Authorization header (used by /auth/login, /auth/refresh,
  // /auth/register).
  skipAuth?: boolean;
}
 
const buildUrl = (path: string, query: Record<string, QueryValue> | undefined): string => {
  const base = env.VITE_API_BASE_URL.replace(/\/$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  let url = `${base}${cleanPath}`;
  if (query !== undefined) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null) {
        continue;
      }
      params.set(key, String(value));
    }
    const qs = params.toString();
    if (qs.length > 0) {
      url += `?${qs}`;
    }
  }
  return url;
};
 
// ───── Refresh deduplication ───────────────────────────────────────────
// Multiple in-flight requests that all 401 must NOT each call /auth/refresh.
// First caller starts the refresh; subsequent callers await the same promise.
 
let refreshPromise: Promise<string | null> | null = null;
 
const performRefresh = async (): Promise<string | null> => {
  const refreshToken = authStorage.getRefreshToken();
  if (refreshToken === null) {
    return null;
  }
 
  const url = buildUrl('/auth/refresh', undefined);
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    return null;
  }
 
  if (!response.ok) {
    return null;
  }
 
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return null;
  }
 
  const result = tokenPairSchema.safeParse(payload);
  if (!result.success) {
    return null;
  }
 
  authStorage.setRefreshToken(result.data.refreshToken);
  useAuthStore.getState().setSession(result.data.user, result.data.accessToken);
  return result.data.accessToken;
};
 
export const refreshAccessToken = (): Promise<string | null> => {
  if (refreshPromise !== null) {
    return refreshPromise;
  }
  refreshPromise = performRefresh().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
};
 
// ───── Error parsing ───────────────────────────────────────────────────
 
const parseErrorResponse = async (response: Response): Promise<ApiError> => {
  let payload: ApiErrorResponse | null = null;
  try {
    payload = (await response.json()) as ApiErrorResponse;
  } catch {
    // Body wasn't JSON — fall back to status-based error.
  }
 
  return new ApiError(
    response.status,
    payload?.error.code ?? 'UNKNOWN_ERROR',
    payload?.error.message ?? response.statusText,
    payload?.error.details ?? null,
    payload?.error.requestId,
  );
};
 
// ───── Core request ────────────────────────────────────────────────────
 
interface InternalConfig<T> extends RequestConfig<T> {
  _retried?: boolean;
}
 
const executeRequest = async <T>(config: InternalConfig<T>): Promise<T> => {
  const url = buildUrl(config.path, config.query);
  const method = config.method ?? 'GET';
 
  const headers: Record<string, string> = { ...config.headers };
  if (config.body !== undefined && headers['Content-Type'] === undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (config.skipAuth !== true) {
    const token = useAuthStore.getState().accessToken;
    if (token !== null) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }
 
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: config.body === undefined ? undefined : JSON.stringify(config.body),
      ...(config.signal !== undefined && { signal: config.signal }),
    });
  } catch (err) {
    // Network error / aborted
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed');
  }
 
  // 401 path: try a single refresh-and-retry. After one retry, give up.
  if (response.status === 401 && config.skipAuth !== true && config._retried !== true) {
    const newToken = await refreshAccessToken();
    if (newToken !== null) {
      return executeRequest({ ...config, _retried: true });
    }
    // Refresh failed → drop session entirely so guards redirect to /login.
    authStorage.clearRefreshToken();
    useAuthStore.getState().clearSession();
    throw await parseErrorResponse(response);
  }
 
  if (!response.ok) {
    throw await parseErrorResponse(response);
  }
 
  // 204 No Content
  if (response.status === 204) {
    return config.schema.parse(undefined) as T;
  }
 
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'Response was not valid JSON');
  }
 
  try {
    return config.schema.parse(payload);
  } catch (err) {
    if (err instanceof ZodError) {
      throw new ApiError(
        response.status,
        'RESPONSE_SHAPE_MISMATCH',
        'Response did not match expected schema',
        err.flatten(),
      );
    }
    throw err;
  }
};
 
export const apiClient = <T>(config: RequestConfig<T>): Promise<T> => {
  return executeRequest(config);
};