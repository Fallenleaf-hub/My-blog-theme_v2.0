import { createMiddleware } from 'hono/factory';
import { getCookie } from 'hono/cookie';
import type { AppContextEnv } from '../types';
import { verifySessionJwt } from '../utils/crypto';

export const SESSION_COOKIE_NAME = 'leafblog_session';

export function getAuthSecret(env: AppContextEnv['Bindings']): string {
  return env.AUTH_SECRET || 'fallback-dev-only-secret-change-me';
}

export function getAdminPassword(env: AppContextEnv['Bindings']): string {
  return env.ADMIN_PASSWORD || 'admin';
}

export const requireAdminAuth = createMiddleware<AppContextEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) {
    return c.json({ success: false, error: 'Unauthorized' }, 401);
  }

  const payload = await verifySessionJwt(token, getAuthSecret(c.env));
  if (!payload) {
    return c.json({ success: false, error: 'Session expired or invalid' }, 401);
  }

  c.set('adminAuthenticated', true);
  await next();
});
