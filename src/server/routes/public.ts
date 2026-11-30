import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { commentInputSchema } from '../../shared/schemas';
import type { ArticlePageData, HomeBootstrapData } from '../../shared/types';
import { getAuthSecret, SESSION_COOKIE_NAME } from '../middleware/auth';
import { isGitHubCacheStale, syncGitHubMetrics } from '../services/github';
import {
  addArticleComment,
  getArticleById,
  getArticleBySlug,
  getArticleComments,
  getArticlesIndex,
  getArticleStats,
  getGitHubCache,
  getHomeConfig,
  getMemoLikes,
  getSiteConfig,
  incrementArticleLike,
  incrementArticleView,
  incrementMemoLikes,
  toPublicComments,
} from '../services/kv';
import {
  canAcceptLowPriorityPublicWrite,
  checkAndConsumeRateLimit,
  incrementDailyPublicWriteCount,
  isBotUserAgent,
} from '../services/quota';
import type { AppContextEnv } from '../types';
import { hashIp, verifySessionJwt } from '../utils/crypto';

export const publicRoutes = new Hono<AppContextEnv>();

function getClientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

publicRoutes.get('/bootstrap', async (c) => {
  const kv = c.env.LEAFBLOG_KV;
  const [siteConfig, homeConfig, allArticles, githubCache] = await Promise.all([
    getSiteConfig(kv),
    getHomeConfig(kv),
    getArticlesIndex(kv),
    getGitHubCache(kv),
  ]);

  const memoLikes = await getMemoLikes(kv, homeConfig.memo.baseLikes);
  const publishedArticles = allArticles.filter((a) => a.status === 'published');

  // Background refresh for GitHub metrics if enabled and stale
  const shouldSyncGitHub =
    (homeConfig.starProject.syncGithubStars && Boolean(homeConfig.starProject.githubRepo)) ||
    (homeConfig.pulse.syncGithub && Boolean(homeConfig.pulse.githubUsername));

  if (shouldSyncGitHub && isGitHubCacheStale(githubCache)) {
    const syncPromise = syncGitHubMetrics(kv, homeConfig, c.env.GITHUB_TOKEN).catch((err) => {
      console.error(JSON.stringify({ message: 'github background sync failed', error: String(err) }));
    });
    try {
      c.executionCtx.waitUntil(syncPromise);
    } catch {
      // ignore outside worker execution context
    }
  }

  const data: HomeBootstrapData = {
    siteConfig,
    homeConfig,
    articles: publishedArticles,
    githubCache,
    memoLikes,
  };

  return c.json({ success: true, data });
});

publicRoutes.get('/articles/:slug', async (c) => {
  const slug = c.req.param('slug');
  const kv = c.env.LEAFBLOG_KV;

  const [siteConfig, article, allArticles] = await Promise.all([
    getSiteConfig(kv),
    getArticleBySlug(kv, slug),
    getArticlesIndex(kv),
  ]);

  if (!article) {
    return c.json({ success: false, error: '文章不存在' }, 404);
  }

  // Allow admin previewing drafts
  if (article.status !== 'published') {
    const token = getCookie(c, SESSION_COOKIE_NAME);
    const session = token ? await verifySessionJwt(token, getAuthSecret(c.env)) : null;
    if (!session) {
      return c.json({ success: false, error: '文章不存在' }, 404);
    }
  }

  const [stats, comments] = await Promise.all([
    getArticleStats(kv, article.id),
    getArticleComments(kv, article.id),
  ]);

  const published = allArticles.filter((a) => a.status === 'published');
  const currentIdx = published.findIndex((a) => a.id === article.id);
  const newer = currentIdx > 0 ? published[currentIdx - 1] : null;
  const older = currentIdx >= 0 && currentIdx < published.length - 1 ? published[currentIdx + 1] : null;

  const data: ArticlePageData = {
    siteConfig,
    article,
    stats,
    comments: toPublicComments(comments),
    newer: newer ? { id: newer.id, slug: newer.slug, title: newer.title } : null,
    older: older ? { id: older.id, slug: older.slug, title: older.title } : null,
  };

  return c.json({ success: true, data });
});

publicRoutes.post('/articles/:id/view', async (c) => {
  const id = c.req.param('id');
  const kv = c.env.LEAFBLOG_KV;
  const ua = c.req.header('user-agent');

  const current = await getArticleStats(kv, id);
  if (isBotUserAgent(ua)) {
    return c.json({ success: true, stats: current, counted: false });
  }

  const cookieName = `lb_v_${id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
  if (getCookie(c, cookieName) === '1') {
    return c.json({ success: true, stats: current, counted: false });
  }

  const canWrite = await canAcceptLowPriorityPublicWrite(kv);
  if (!canWrite) {
    return c.json({ success: true, stats: current, counted: false, degraded: true });
  }

  const article = await getArticleById(kv, id);
  if (!article || article.status !== 'published') {
    return c.json({ success: false, error: '文章不存在' }, 404);
  }

  const next = await incrementArticleView(kv, id);
  await incrementDailyPublicWriteCount(kv, 2);

  const isHttps = new URL(c.req.url).protocol === 'https:';
  setCookie(c, cookieName, '1', {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'Lax',
    path: '/',
    maxAge: 24 * 3600,
  });

  return c.json({ success: true, stats: next, counted: true });
});

publicRoutes.post('/articles/:id/like', async (c) => {
  const id = c.req.param('id');
  const kv = c.env.LEAFBLOG_KV;
  const ipHash = await hashIp(getClientIp(c.req.raw), getAuthSecret(c.env));

  const rl = await checkAndConsumeRateLimit(kv, `like_${id}`, ipHash, 3, 600);
  if (!rl.allowed) {
    const current = await getArticleStats(kv, id);
    return c.json({ success: false, error: '操作过于频繁，请稍后再试', stats: current }, 429);
  }

  const next = await incrementArticleLike(kv, id);
  await incrementDailyPublicWriteCount(kv, 2);
  return c.json({ success: true, stats: next });
});

publicRoutes.post('/memo/like', async (c) => {
  const kv = c.env.LEAFBLOG_KV;
  const ipHash = await hashIp(getClientIp(c.req.raw), getAuthSecret(c.env));

  const rl = await checkAndConsumeRateLimit(kv, 'like_memo', ipHash, 3, 600);
  if (!rl.allowed) {
    const home = await getHomeConfig(kv);
    const likes = await getMemoLikes(kv, home.memo.baseLikes);
    return c.json({ success: false, error: '点赞太快啦，休息一下吧', likes }, 429);
  }

  const home = await getHomeConfig(kv);
  const likes = await incrementMemoLikes(kv, home.memo.baseLikes);
  await incrementDailyPublicWriteCount(kv, 2);
  return c.json({ success: true, likes });
});

publicRoutes.post('/articles/:id/comments', async (c) => {
  const id = c.req.param('id');
  const kv = c.env.LEAFBLOG_KV;

  const [siteConfig, article] = await Promise.all([
    getSiteConfig(kv),
    getArticleById(kv, id),
  ]);

  if (!article || article.status !== 'published') {
    return c.json({ success: false, error: '文章不存在' }, 404);
  }
  if (!siteConfig.commentsEnabled || !article.commentsEnabled) {
    return c.json({ success: false, error: '该文章已关闭评论' }, 403);
  }

  const rawBody = await c.req.json().catch(() => null);
  const parsed = commentInputSchema.safeParse(rawBody);
  if (!parsed.success) {
    return c.json(
      { success: false, error: parsed.error.issues[0]?.message || '评论内容校验失败' },
      400
    );
  }

  // Honeypot anti-spam trap: silently accept without writing to KV
  if (parsed.data.hp && parsed.data.hp.trim().length > 0) {
    return c.json({ success: true, status: 'pending', message: '评论已提交，等待审核' });
  }

  const ipHash = await hashIp(getClientIp(c.req.raw), getAuthSecret(c.env));
  const rlMinute = await checkAndConsumeRateLimit(kv, 'cmt_m', ipHash, 2, 60);
  if (!rlMinute.allowed) {
    return c.json({ success: false, error: '评论提交太频繁，请 1 分钟后再试' }, 429);
  }
  const rlHour = await checkAndConsumeRateLimit(kv, 'cmt_h', ipHash, 10, 3600);
  if (!rlHour.allowed) {
    return c.json({ success: false, error: '您本小时评论次数已达上限，请稍后再试' }, 429);
  }

  const initialStatus = siteConfig.commentModeration === 'auto' ? 'approved' : 'pending';
  const saved = await addArticleComment(kv, id, {
    author: parsed.data.author,
    email: parsed.data.email || undefined,
    website: parsed.data.website || undefined,
    content: parsed.data.content,
    parentId: parsed.data.parentId || undefined,
    isAdmin: false,
    status: initialStatus,
  });
  await incrementDailyPublicWriteCount(kv, 3);

  const { email: _hidden, ...publicComment } = saved;
  return c.json({
    success: true,
    status: saved.status,
    comment: publicComment,
    message:
      saved.status === 'approved'
        ? '评论发布成功'
        : '评论已提交，经博主审核后将立即展示',
  });
});
