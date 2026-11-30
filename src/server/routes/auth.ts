import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { loginInputSchema } from '../../shared/schemas';
import {
  getAdminPassword,
  getAuthSecret,
  SESSION_COOKIE_NAME,
} from '../middleware/auth';
import {
  checkAndConsumeRateLimit,
  clearRateLimit,
  getRateLimitCount,
} from '../services/quota';
import type { AppContextEnv } from '../types';
import {
  hashIp,
  signSessionJwt,
  timingSafeEqualStr,
  verifySessionJwt,
} from '../utils/crypto';

export const authRoutes = new Hono<AppContextEnv>();

const LOGIN_MAX_FAILURES = 5;
const LOGIN_LOCK_WINDOW_SEC = 15 * 60;

function getClientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

authRoutes.post('/login', async (c) => {
  const secret = getAuthSecret(c.env);
  const ipHash = await hashIp(getClientIp(c.req.raw), secret);

  const currentFailures = await getRateLimitCount(c.env.LEAFBLOG_KV, 'login_fail', ipHash);
  if (currentFailures >= LOGIN_MAX_FAILURES) {
    return c.json(
      {
        success: false,
        error: '尝试次数过多，请 15 分钟后再试',
        locked: true,
      },
      429
    );
  }

  const rawBody = await c.req.json().catch(() => null);
  const parsed = loginInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json({ success: false, error: '请输入管理员密码' }, 400);
  }

  const expectedPassword = getAdminPassword(c.env);
  const isValid = await timingSafeEqualStr(parsed.data.password, expectedPassword);

  if (!isValid) {
    const rl = await checkAndConsumeRateLimit(
      c.env.LEAFBLOG_KV,
      'login_fail',
      ipHash,
      LOGIN_MAX_FAILURES,
      LOGIN_LOCK_WINDOW_SEC
    );
    return c.json(
      {
        success: false,
        error:
          rl.remaining > 0
            ? `密码错误，还可尝试 ${rl.remaining} 次`
            : '密码错误次数过多，已锁定 15 分钟',
        remaining: rl.remaining,
      },
      401
    );
  }

  await clearRateLimit(c.env.LEAFBLOG_KV, 'login_fail', ipHash);

  const ttlSeconds = parsed.data.remember ? 30 * 24 * 3600 : 7 * 24 * 3600;
  const jwt = await signSessionJwt(secret, ttlSeconds);
  const isHttps = new URL(c.req.url).protocol === 'https:';

  setCookie(c, SESSION_COOKIE_NAME, jwt, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: ttlSeconds,
  });

  return c.json({ success: true, message: '登录成功' });
});

authRoutes.post('/logout', (c) => {
  deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
  return c.json({ success: true });
});

authRoutes.get('/me', async (c) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) {
    return c.json({ authenticated: false });
  }
  const payload = await verifySessionJwt(token, getAuthSecret(c.env));
  if (!payload) {
    return c.json({ authenticated: false });
  }
  return c.json({ authenticated: true, exp: payload.exp });
});
