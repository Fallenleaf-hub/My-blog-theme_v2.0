import { Hono } from 'hono';
import {
  adminReplySchema,
  articleInputSchema,
  homeLayoutConfigSchema,
  siteConfigSchema,
} from '../../shared/schemas';
import type { BackupPayload, SystemStatus } from '../../shared/types';
import { requireAdminAuth } from '../middleware/auth';
import { purgeCloudflareZoneCache } from '../services/cache';
import { syncGitHubMetrics } from '../services/github';
import {
  addArticleComment,
  bumpVersionMeta,
  createArticle,
  deleteArticle,
  deleteComment,
  deleteMediaFile,
  exportFullBackup,
  getAllAdminComments,
  getArticleById,
  getArticlesIndex,
  getArticleStats,
  getGitHubCache,
  getHomeConfig,
  getMediaIndex,
  getSiteConfig,
  getVersionMeta,
  importFullBackup,
  saveHomeConfig,
  saveMediaFile,
  saveSiteConfig,
  setMemoLikes,
  updateArticle,
  updateCommentStatus,
} from '../services/kv';
import {
  DAILY_PUBLIC_WRITE_SOFT_LIMIT,
  getDailyPublicWriteCount,
} from '../services/quota';
import type { AppContextEnv } from '../types';

export const adminRoutes = new Hono<AppContextEnv>();

adminRoutes.use('*', requireAdminAuth);

// 1. Dashboard Status & Quota Overview
adminRoutes.get('/status', async (c) => {
  const kv = c.env.LEAFBLOG_KV;
  const [versionMeta, articles, pendingComments, media, dailyWrites] = await Promise.all([
    getVersionMeta(kv),
    getArticlesIndex(kv),
    getAllAdminComments(kv, 'pending'),
    getMediaIndex(kv),
    getDailyPublicWriteCount(kv),
  ]);

  const status: SystemStatus = {
    version: versionMeta.v,
    kvConnected: true,
    articleCount: articles.length,
    publishedCount: articles.filter((a) => a.status === 'published').length,
    draftCount: articles.filter((a) => a.status === 'draft').length,
    pendingCommentCount: pendingComments.length,
    mediaCount: media.length,
    mediaTotalBytes: media.reduce((sum, item) => sum + item.size, 0),
    dailyPublicWrites: dailyWrites,
    dailyPublicWriteSoftLimit: DAILY_PUBLIC_WRITE_SOFT_LIMIT,
    viewWriteDegraded: dailyWrites >= DAILY_PUBLIC_WRITE_SOFT_LIMIT,
    zonePurgeConfigured: Boolean(c.env.CF_ZONE_ID && c.env.CF_API_TOKEN),
    githubTokenConfigured: Boolean(c.env.GITHUB_TOKEN),
  };

  return c.json({ success: true, data: status });
});

// 2. Site Global Config
adminRoutes.get('/config/site', async (c) => {
  const config = await getSiteConfig(c.env.LEAFBLOG_KV);
  return c.json({ success: true, data: config });
});

adminRoutes.put('/config/site', async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = siteConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json(
      { success: false, error: parsed.error.issues[0]?.message || '站点配置校验失败' },
      400
    );
  }
  await saveSiteConfig(c.env.LEAFBLOG_KV, parsed.data);
  return c.json({ success: true, data: parsed.data, message: '全局设置已保存并立即生效' });
});

// 3. Home Bento Config
adminRoutes.get('/config/home', async (c) => {
  const [config, githubCache] = await Promise.all([
    getHomeConfig(c.env.LEAFBLOG_KV),
    getGitHubCache(c.env.LEAFBLOG_KV),
  ]);
  return c.json({ success: true, data: config, githubCache });
});

adminRoutes.put('/config/home', async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = homeLayoutConfigSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json(
      { success: false, error: parsed.error.issues[0]?.message || '主页配置校验失败' },
      400
    );
  }
  await saveHomeConfig(c.env.LEAFBLOG_KV, parsed.data);
  await setMemoLikes(c.env.LEAFBLOG_KV, parsed.data.memo.baseLikes);
  return c.json({ success: true, data: parsed.data, message: '主页 Bento 配置已保存并实时生效' });
});

// 4. Manual GitHub Sync
adminRoutes.post('/github/sync', async (c) => {
  const home = await getHomeConfig(c.env.LEAFBLOG_KV);
  const cache = await syncGitHubMetrics(c.env.LEAFBLOG_KV, home, c.env.GITHUB_TOKEN);
  await bumpVersionMeta(c.env.LEAFBLOG_KV);
  return c.json({ success: true, data: cache });
});

// 5. Articles CRUD
adminRoutes.get('/articles', async (c) => {
  const kv = c.env.LEAFBLOG_KV;
  const articles = await getArticlesIndex(kv);
  const enriched = await Promise.all(
    articles.map(async (art) => {
      const stats = await getArticleStats(kv, art.id);
      return { ...art, views: stats.views, likes: stats.likes };
    })
  );
  return c.json({ success: true, articles: enriched });
});

adminRoutes.get('/articles/:id', async (c) => {
  const id = c.req.param('id');
  const article = await getArticleById(c.env.LEAFBLOG_KV, id);
  if (!article) {
    return c.json({ success: false, error: '文章不存在' }, 404);
  }
  return c.json({ success: true, article });
});

adminRoutes.post('/articles', async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = articleInputSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json(
      { success: false, error: parsed.error.issues[0]?.message || '文章字段校验失败' },
      400
    );
  }
  try {
    const created = await createArticle(c.env.LEAFBLOG_KV, parsed.data);
    return c.json({ success: true, article: created, message: '文章已创建并同步生效' }, 201);
  } catch (e) {
    return c.json({ success: false, error: e instanceof Error ? e.message : String(e) }, 409);
  }
});

adminRoutes.put('/articles/:id', async (c) => {
  const id = c.req.param('id');
  const raw = await c.req.json().catch(() => null);
  const parsed = articleInputSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json(
      { success: false, error: parsed.error.issues[0]?.message || '文章字段校验失败' },
      400
    );
  }
  try {
    const updated = await updateArticle(c.env.LEAFBLOG_KV, id, parsed.data);
    return c.json({ success: true, article: updated, message: '文章已更新并实时生效' });
  } catch (e) {
    return c.json({ success: false, error: e instanceof Error ? e.message : String(e) }, 409);
  }
});

adminRoutes.delete('/articles/:id', async (c) => {
  const id = c.req.param('id');
  const ok = await deleteArticle(c.env.LEAFBLOG_KV, id);
  if (!ok) {
    return c.json({ success: false, error: '文章不存在' }, 404);
  }
  return c.json({ success: true, message: '文章已删除' });
});

// 6. Comments Moderation & Admin Reply
adminRoutes.get('/comments', async (c) => {
  const filter = (c.req.query('status') || 'all') as 'pending' | 'approved' | 'all';
  const records = await getAllAdminComments(
    c.env.LEAFBLOG_KV,
    filter === 'pending' || filter === 'approved' ? filter : 'all'
  );
  return c.json({ success: true, comments: records });
});

adminRoutes.patch('/comments/:articleId/:commentId', async (c) => {
  const articleId = c.req.param('articleId');
  const commentId = c.req.param('commentId');
  const body = (await c.req.json().catch(() => ({}))) as { status?: 'pending' | 'approved' };
  const nextStatus = body.status === 'pending' ? 'pending' : 'approved';

  const updated = await updateCommentStatus(c.env.LEAFBLOG_KV, articleId, commentId, nextStatus);
  if (!updated) {
    return c.json({ success: false, error: '评论不存在' }, 404);
  }
  return c.json({ success: true, comment: updated });
});

adminRoutes.delete('/comments/:articleId/:commentId', async (c) => {
  const articleId = c.req.param('articleId');
  const commentId = c.req.param('commentId');
  const ok = await deleteComment(c.env.LEAFBLOG_KV, articleId, commentId);
  if (!ok) {
    return c.json({ success: false, error: '评论不存在' }, 404);
  }
  return c.json({ success: true });
});

adminRoutes.post('/comments/:articleId/:commentId/reply', async (c) => {
  const articleId = c.req.param('articleId');
  const commentId = c.req.param('commentId');
  const raw = await c.req.json().catch(() => null);
  const parsed = adminReplySchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ success: false, error: '回复内容不能为空' }, 400);
  }

  const siteConfig = await getSiteConfig(c.env.LEAFBLOG_KV);
  // Also auto-approve parent comment if it was pending
  await updateCommentStatus(c.env.LEAFBLOG_KV, articleId, commentId, 'approved');

  const reply = await addArticleComment(c.env.LEAFBLOG_KV, articleId, {
    author: siteConfig.authorName || siteConfig.siteName,
    content: parsed.data.content,
    parentId: commentId,
    isAdmin: true,
    status: 'approved',
  });

  return c.json({ success: true, comment: reply });
});

// 7. Media Library (KV Light Media Store, max 2MB per image)
const ALLOWED_MIME = new Set([
  'image/webp',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/svg+xml',
  'image/avif',
]);
const MAX_MEDIA_BYTES = 2 * 1024 * 1024; // 2MB

adminRoutes.get('/media', async (c) => {
  const items = await getMediaIndex(c.env.LEAFBLOG_KV);
  return c.json({ success: true, items });
});

adminRoutes.post('/media', async (c) => {
  const form = await c.req.formData().catch(() => null);
  if (!form) {
    return c.json({ success: false, error: '请使用 multipart/form-data 上传文件' }, 400);
  }
  const file = form.get('file');
  if (!(file instanceof File)) {
    return c.json({ success: false, error: '未检测到上传文件字段 file' }, 400);
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return c.json(
      { success: false, error: `不支持的图片类型: ${file.type || 'unknown'}` },
      400
    );
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return c.json(
      { success: false, error: '单张图片不能超过 2MB，请先压缩后上传' },
      413
    );
  }

  const buffer = await file.arrayBuffer();
  const saved = await saveMediaFile(c.env.LEAFBLOG_KV, {
    filename: file.name || 'image.webp',
    mimeType: file.type,
    data: buffer,
  });

  return c.json({ success: true, item: saved }, 201);
});

adminRoutes.delete('/media/:id', async (c) => {
  const id = c.req.param('id');
  const ok = await deleteMediaFile(c.env.LEAFBLOG_KV, id);
  if (!ok) {
    return c.json({ success: false, error: '媒体文件不存在' }, 404);
  }
  return c.json({ success: true });
});

// 8. Full Backup Export & Restore
adminRoutes.get('/backup', async (c) => {
  const payload = await exportFullBackup(c.env.LEAFBLOG_KV);
  const dateTag = new Date().toISOString().slice(0, 10);
  c.header('Content-Disposition', `attachment; filename="leafblog-backup-${dateTag}.json"`);
  return c.json(payload);
});

adminRoutes.post('/backup', async (c) => {
  const raw = (await c.req.json().catch(() => null)) as Partial<BackupPayload> | null;
  if (!raw || !raw.siteConfig || !raw.homeConfig || !Array.isArray(raw.articles)) {
    return c.json({ success: false, error: '备份文件格式不正确，缺少核心字段' }, 400);
  }

  const validSite = siteConfigSchema.safeParse(raw.siteConfig);
  const validHome = homeLayoutConfigSchema.safeParse(raw.homeConfig);
  if (!validSite.success || !validHome.success) {
    return c.json({ success: false, error: '备份文件中的站点或主页配置校验未通过' }, 400);
  }

  const result = await importFullBackup(c.env.LEAFBLOG_KV, {
    schemaVersion: '2.0',
    exportedAt: raw.exportedAt || new Date().toISOString(),
    siteConfig: validSite.data,
    homeConfig: validHome.data,
    articles: raw.articles,
    stats: raw.stats || {},
    memoLikes: typeof raw.memoLikes === 'number' ? raw.memoLikes : validHome.data.memo.baseLikes,
    comments: raw.comments || {},
    mediaIndex: Array.isArray(raw.mediaIndex) ? raw.mediaIndex : [],
  });

  return c.json({
    success: true,
    message: `恢复完成：共导入 ${result.articles} 篇文章与 ${result.comments} 条评论`,
    ...result,
  });
});

// 9. Cache Purge
adminRoutes.post('/cache/purge', async (c) => {
  const version = await bumpVersionMeta(c.env.LEAFBLOG_KV);
  const zoneResult = await purgeCloudflareZoneCache(c.env);
  return c.json({
    success: true,
    version: version.v,
    zonePurged: zoneResult.purged,
    message: zoneResult.message,
  });
});
