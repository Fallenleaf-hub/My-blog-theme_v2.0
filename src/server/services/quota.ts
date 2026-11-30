// KV Free-Tier Write Quota Guard & IP Rate Limiter

export const DAILY_PUBLIC_WRITE_SOFT_LIMIT = 700; // Reserves ~300 daily writes for Admin CMS on KV free plan (1,000/day)

const BOT_UA_PATTERN = /bot|crawler|spider|slurp|curl|wget|headless|lighthouse|python-requests|go-http-client|facebookexternalhit|twitterbot|discordbot|telegrambot|slackbot|whatsapp|bingpreview|bytespider|gptbot|claudebot|ahrefs|semrush/i;

export function isBotUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return true;
  return BOT_UA_PATTERN.test(ua);
}

export function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getDailyPublicWriteCount(kv: KVNamespace): Promise<number> {
  const raw = await kv.get(`quota:writes:${getTodayDateKey()}`);
  const parsed = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function incrementDailyPublicWriteCount(kv: KVNamespace, delta = 1): Promise<number> {
  const key = `quota:writes:${getTodayDateKey()}`;
  const current = await getDailyPublicWriteCount(kv);
  const next = current + delta;
  await kv.put(key, String(next), { expirationTtl: 172800 });
  return next;
}

export async function canAcceptLowPriorityPublicWrite(kv: KVNamespace): Promise<boolean> {
  const count = await getDailyPublicWriteCount(kv);
  return count < DAILY_PUBLIC_WRITE_SOFT_LIMIT;
}

export interface RateLimitResult {
  allowed: boolean;
  current: number;
  remaining: number;
}

/**
 * Simple KV-backed fixed-window rate limiter.
 * Note: Only writes to KV when invoked on write endpoints (login, like, comment).
 */
export async function checkAndConsumeRateLimit(
  kv: KVNamespace,
  scope: string,
  ipHash: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const key = `rl:${scope}:${ipHash}`;
  const raw = await kv.get(key);
  const current = raw ? Number.parseInt(raw, 10) : 0;

  if (current >= limit) {
    return { allowed: false, current, remaining: 0 };
  }

  const next = current + 1;
  await kv.put(key, String(next), { expirationTtl: Math.max(60, windowSeconds) });
  return { allowed: true, current: next, remaining: Math.max(0, limit - next) };
}

export async function getRateLimitCount(
  kv: KVNamespace,
  scope: string,
  ipHash: string
): Promise<number> {
  const raw = await kv.get(`rl:${scope}:${ipHash}`);
  const parsed = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function clearRateLimit(
  kv: KVNamespace,
  scope: string,
  ipHash: string
): Promise<void> {
  await kv.delete(`rl:${scope}:${ipHash}`);
}
