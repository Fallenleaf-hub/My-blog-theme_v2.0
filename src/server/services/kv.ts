import {
  DEFAULT_HOME_CONFIG,
  DEFAULT_SEED_ARTICLES,
  DEFAULT_SITE_CONFIG,
} from '../../shared/defaults';
import type {
  AdminCommentRecord,
  ArticleDetail,
  ArticleStats,
  ArticleSummary,
  BackupPayload,
  CommentItem,
  GitHubSyncCache,
  HomeLayoutConfig,
  MediaItem,
  PublicCommentItem,
  SiteConfig,
} from '../../shared/types';
import { generateShortId, sha256Hex } from '../utils/crypto';
import { calculateReadingMeta, extractPlainSummary } from '../utils/html';

const KEYS = {
  version: 'meta:version',
  siteConfig: 'config:site',
  homeConfig: 'config:home',
  githubCache: 'cache:github',
  articlesIndex: 'articles:index',
  article: (id: string) => `article:${id}`,
  slug: (slug: string) => `slug:${slug}`,
  memoStats: 'stats:memo',
  articleStats: (id: string) => `stats:article:${id}`,
  comments: (articleId: string) => `comments:${articleId}`,
  mediaIndex: 'media:index',
  media: (id: string) => `media:${id}`,
};

export interface VersionMeta {
  v: number;
  updatedAt: string;
}

export async function getVersionMeta(kv: KVNamespace): Promise<VersionMeta> {
  const data = await kv.get<VersionMeta>(KEYS.version, 'json');
  if (data && typeof data.v === 'number') return data;
  return { v: 1, updatedAt: new Date().toISOString() };
}

export async function bumpVersionMeta(kv: KVNamespace): Promise<VersionMeta> {
  const current = await getVersionMeta(kv);
  const next: VersionMeta = {
    v: current.v + 1,
    updatedAt: new Date().toISOString(),
  };
  await kv.put(KEYS.version, JSON.stringify(next));
  return next;
}

export async function getSiteConfig(kv: KVNamespace): Promise<SiteConfig> {
  const saved = await kv.get<Partial<SiteConfig>>(KEYS.siteConfig, 'json');
  if (!saved) return DEFAULT_SITE_CONFIG;
  return {
    ...DEFAULT_SITE_CONFIG,
    ...saved,
    navItems: Array.isArray(saved.navItems) ? saved.navItems : DEFAULT_SITE_CONFIG.navItems,
    socialLinks: Array.isArray(saved.socialLinks) ? saved.socialLinks : DEFAULT_SITE_CONFIG.socialLinks,
  };
}

export async function saveSiteConfig(kv: KVNamespace, config: SiteConfig): Promise<void> {
  await kv.put(KEYS.siteConfig, JSON.stringify(config));
  await bumpVersionMeta(kv);
}

export async function getHomeConfig(kv: KVNamespace): Promise<HomeLayoutConfig> {
  const saved = await kv.get<Partial<HomeLayoutConfig>>(KEYS.homeConfig, 'json');
  if (!saved) return DEFAULT_HOME_CONFIG;
  return {
    modules: { ...DEFAULT_HOME_CONFIG.modules, ...(saved.modules || {}) },
    identity: { ...DEFAULT_HOME_CONFIG.identity, ...(saved.identity || {}) },
    starProject: {
      ...DEFAULT_HOME_CONFIG.starProject,
      ...(saved.starProject || {}),
      drawerDetail: {
        ...DEFAULT_HOME_CONFIG.starProject.drawerDetail,
        ...(saved.starProject?.drawerDetail || {}),
      },
    },
    gear: { ...DEFAULT_HOME_CONFIG.gear, ...(saved.gear || {}) },
    memo: { ...DEFAULT_HOME_CONFIG.memo, ...(saved.memo || {}) },
    pulse: (() => {
      const merged = { ...DEFAULT_HOME_CONFIG.pulse, ...(saved.pulse || {}) };
      const cleanedMetrics = (merged.metrics || []).filter((m) => m.label.trim() !== '构建成功率');
      return {
        ...merged,
        metrics: cleanedMetrics.length > 0 ? cleanedMetrics : DEFAULT_HOME_CONFIG.pulse.metrics,
      };
    })(),
  };
}

export async function saveHomeConfig(kv: KVNamespace, config: HomeLayoutConfig): Promise<void> {
  await kv.put(KEYS.homeConfig, JSON.stringify(config));
  await bumpVersionMeta(kv);
}

export async function getGitHubCache(kv: KVNamespace): Promise<GitHubSyncCache | null> {
  return kv.get<GitHubSyncCache>(KEYS.githubCache, 'json');
}

export async function saveGitHubCache(kv: KVNamespace, cache: GitHubSyncCache): Promise<void> {
  await kv.put(KEYS.githubCache, JSON.stringify(cache));
}

function toSummary(detail: ArticleDetail): ArticleSummary {
  const { contentMd: _unused, ...summary } = detail;
  return summary;
}

/**
 * Returns articles index. When KV is pristine (never initialized), returns built-in seed article
 * without spending any KV write quota.
 */
export async function getArticlesIndex(kv: KVNamespace): Promise<ArticleSummary[]> {
  const index = await kv.get<ArticleSummary[]>(KEYS.articlesIndex, 'json');
  if (index === null) {
    return DEFAULT_SEED_ARTICLES.map(toSummary);
  }
  return index.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

async function ensureMaterializedIndex(kv: KVNamespace): Promise<ArticleSummary[]> {
  const existing = await kv.get<ArticleSummary[]>(KEYS.articlesIndex, 'json');
  if (existing !== null) return existing;

  // Materialize seed articles on first admin mutation
  const summaries: ArticleSummary[] = [];
  for (const seed of DEFAULT_SEED_ARTICLES) {
    await kv.put(KEYS.article(seed.id), JSON.stringify(seed));
    await kv.put(KEYS.slug(seed.slug), seed.id);
    summaries.push(toSummary(seed));
  }
  await kv.put(KEYS.articlesIndex, JSON.stringify(summaries));
  return summaries;
}

export async function getArticleById(kv: KVNamespace, id: string): Promise<ArticleDetail | null> {
  const detail = await kv.get<ArticleDetail>(KEYS.article(id), 'json');
  if (detail) return detail;

  const indexExists = await kv.get(KEYS.articlesIndex);
  if (indexExists === null) {
    return DEFAULT_SEED_ARTICLES.find((a) => a.id === id) || null;
  }
  return null;
}

export async function getArticleBySlug(kv: KVNamespace, slug: string): Promise<ArticleDetail | null> {
  const mappedId = await kv.get(KEYS.slug(slug));
  if (mappedId) {
    const found = await kv.get<ArticleDetail>(KEYS.article(mappedId), 'json');
    if (found) return found;
  }

  // Fallback: direct id lookup or pristine seed
  const byId = await kv.get<ArticleDetail>(KEYS.article(slug), 'json');
  if (byId) return byId;

  const indexExists = await kv.get(KEYS.articlesIndex);
  if (indexExists === null) {
    return DEFAULT_SEED_ARTICLES.find((a) => a.slug === slug || a.id === slug) || null;
  }
  return null;
}

export interface SaveArticlePayload {
  slug: string;
  title: string;
  summary?: string;
  contentMd: string;
  category: string;
  tags: string[];
  coverImg: string;
  priority: number;
  changefreq: ArticleDetail['changefreq'];
  status: ArticleDetail['status'];
  commentsEnabled: boolean;
  createdAt?: string;
}

export async function createArticle(
  kv: KVNamespace,
  payload: SaveArticlePayload
): Promise<ArticleDetail> {
  const index = await ensureMaterializedIndex(kv);
  const slugConflict = index.find((a) => a.slug === payload.slug);
  if (slugConflict) {
    throw new Error(`Slug "${payload.slug}" 已被其他文章占用`);
  }

  const id = generateShortId('post');
  const now = new Date().toISOString();
  const { wordCount, readingTime } = calculateReadingMeta(payload.contentMd);
  const summary = payload.summary?.trim() || extractPlainSummary(payload.contentMd, 160);

  const detail: ArticleDetail = {
    id,
    slug: payload.slug.trim(),
    title: payload.title.trim(),
    summary,
    contentMd: payload.contentMd,
    category: payload.category.trim() || '技术折腾',
    tags: payload.tags.map((t) => t.trim()).filter(Boolean),
    coverImg: payload.coverImg.trim(),
    readingTime,
    wordCount,
    priority: payload.priority,
    changefreq: payload.changefreq,
    status: payload.status,
    commentsEnabled: payload.commentsEnabled,
    createdAt: payload.createdAt || now,
    updatedAt: now,
  };

  const nextIndex = [toSummary(detail), ...index].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );

  await Promise.all([
    kv.put(KEYS.article(id), JSON.stringify(detail)),
    kv.put(KEYS.slug(detail.slug), id),
    kv.put(KEYS.articlesIndex, JSON.stringify(nextIndex)),
  ]);
  await bumpVersionMeta(kv);
  return detail;
}

export async function updateArticle(
  kv: KVNamespace,
  id: string,
  payload: SaveArticlePayload
): Promise<ArticleDetail> {
  const index = await ensureMaterializedIndex(kv);
  const existing = await getArticleById(kv, id);
  if (!existing) {
    throw new Error('文章不存在');
  }

  const newSlug = payload.slug.trim();
  const slugConflict = index.find((a) => a.slug === newSlug && a.id !== id);
  if (slugConflict) {
    throw new Error(`Slug "${newSlug}" 已被其他文章占用`);
  }

  const now = new Date().toISOString();
  const { wordCount, readingTime } = calculateReadingMeta(payload.contentMd);
  const summary = payload.summary?.trim() || extractPlainSummary(payload.contentMd, 160);

  const updated: ArticleDetail = {
    ...existing,
    slug: newSlug,
    title: payload.title.trim(),
    summary,
    contentMd: payload.contentMd,
    category: payload.category.trim() || '技术折腾',
    tags: payload.tags.map((t) => t.trim()).filter(Boolean),
    coverImg: payload.coverImg.trim(),
    readingTime,
    wordCount,
    priority: payload.priority,
    changefreq: payload.changefreq,
    status: payload.status,
    commentsEnabled: payload.commentsEnabled,
    createdAt: payload.createdAt || existing.createdAt,
    updatedAt: now,
  };

  const nextIndex = index
    .map((item) => (item.id === id ? toSummary(updated) : item))
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  const ops: Promise<unknown>[] = [
    kv.put(KEYS.article(id), JSON.stringify(updated)),
    kv.put(KEYS.slug(newSlug), id),
    kv.put(KEYS.articlesIndex, JSON.stringify(nextIndex)),
  ];
  if (existing.slug !== newSlug) {
    ops.push(kv.delete(KEYS.slug(existing.slug)));
  }

  await Promise.all(ops);
  await bumpVersionMeta(kv);
  return updated;
}

export async function deleteArticle(kv: KVNamespace, id: string): Promise<boolean> {
  const index = await ensureMaterializedIndex(kv);
  const existing = index.find((a) => a.id === id);
  if (!existing) return false;

  const nextIndex = index.filter((a) => a.id !== id);
  await Promise.all([
    kv.put(KEYS.articlesIndex, JSON.stringify(nextIndex)),
    kv.delete(KEYS.article(id)),
    kv.delete(KEYS.slug(existing.slug)),
    kv.delete(KEYS.articleStats(id)),
    kv.delete(KEYS.comments(id)),
  ]);
  await bumpVersionMeta(kv);
  return true;
}

// --- Stats (Memo Likes, Article Views & Likes) ---

export async function getMemoLikes(kv: KVNamespace, baseLikes: number): Promise<number> {
  const data = await kv.get<{ likes: number }>(KEYS.memoStats, 'json');
  if (data && typeof data.likes === 'number') {
    return Math.max(data.likes, baseLikes);
  }
  return baseLikes;
}

export async function incrementMemoLikes(kv: KVNamespace, baseLikes: number): Promise<number> {
  const current = await getMemoLikes(kv, baseLikes);
  const next = current + 1;
  await kv.put(KEYS.memoStats, JSON.stringify({ likes: next }));
  return next;
}

export async function setMemoLikes(kv: KVNamespace, likes: number): Promise<void> {
  await kv.put(KEYS.memoStats, JSON.stringify({ likes: Math.max(0, Math.floor(likes)) }));
}

export async function getArticleStats(kv: KVNamespace, articleId: string): Promise<ArticleStats> {
  const stats = await kv.get<ArticleStats>(KEYS.articleStats(articleId), 'json');
  return stats || { views: 0, likes: 0 };
}

export async function incrementArticleView(kv: KVNamespace, articleId: string): Promise<ArticleStats> {
  const current = await getArticleStats(kv, articleId);
  const next: ArticleStats = { views: current.views + 1, likes: current.likes };
  await kv.put(KEYS.articleStats(articleId), JSON.stringify(next));
  return next;
}

export async function incrementArticleLike(kv: KVNamespace, articleId: string): Promise<ArticleStats> {
  const current = await getArticleStats(kv, articleId);
  const next: ArticleStats = { views: current.views, likes: current.likes + 1 };
  await kv.put(KEYS.articleStats(articleId), JSON.stringify(next));
  return next;
}

// --- Comments ---

export async function getArticleComments(kv: KVNamespace, articleId: string): Promise<CommentItem[]> {
  const list = await kv.get<CommentItem[]>(KEYS.comments(articleId), 'json');
  return Array.isArray(list) ? list : [];
}

export function toPublicComments(items: CommentItem[]): PublicCommentItem[] {
  return items
    .filter((c) => c.status === 'approved')
    .map(({ email: _hidden, ...pub }) => pub);
}

export async function addArticleComment(
  kv: KVNamespace,
  articleId: string,
  input: {
    author: string;
    email?: string;
    website?: string;
    content: string;
    parentId?: string;
    isAdmin: boolean;
    status: CommentItem['status'];
  }
): Promise<CommentItem> {
  const list = await getArticleComments(kv, articleId);
  const emailNorm = (input.email || input.author).trim().toLowerCase();
  const emailHash = (await sha256Hex(emailNorm)).slice(0, 16);

  // Validate website protocol to prevent javascript: XSS
  let safeWebsite = input.website?.trim() || '';
  if (safeWebsite && !/^https?:\/\//i.test(safeWebsite)) {
    safeWebsite = `https://${safeWebsite}`;
  }
  try {
    if (safeWebsite) {
      const parsed = new URL(safeWebsite);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') safeWebsite = '';
    }
  } catch {
    safeWebsite = '';
  }

  const item: CommentItem = {
    id: generateShortId('cmt'),
    articleId,
    parentId: input.parentId || undefined,
    author: input.author.trim(),
    email: input.email?.trim() || undefined,
    emailHash,
    website: safeWebsite || undefined,
    content: input.content.trim(),
    isAdmin: input.isAdmin,
    status: input.status,
    createdAt: new Date().toISOString(),
  };

  list.push(item);
  await kv.put(KEYS.comments(articleId), JSON.stringify(list));
  if (item.status === 'approved') {
    await bumpVersionMeta(kv);
  }
  return item;
}

export async function getAllAdminComments(
  kv: KVNamespace,
  filter: 'pending' | 'approved' | 'all' = 'all'
): Promise<AdminCommentRecord[]> {
  const articles = await getArticlesIndex(kv);
  const perArticle = await Promise.all(
    articles.map(async (art) => {
      const comments = await getArticleComments(kv, art.id);
      return comments.map<AdminCommentRecord>((comment) => ({
        articleId: art.id,
        articleTitle: art.title,
        articleSlug: art.slug,
        comment,
      }));
    })
  );

  const flat = perArticle.flat();
  const filtered =
    filter === 'all' ? flat : flat.filter((rec) => rec.comment.status === filter);
  return filtered.sort((a, b) => b.comment.createdAt.localeCompare(a.comment.createdAt));
}

export async function updateCommentStatus(
  kv: KVNamespace,
  articleId: string,
  commentId: string,
  status: CommentItem['status']
): Promise<CommentItem | null> {
  const list = await getArticleComments(kv, articleId);
  const idx = list.findIndex((c) => c.id === commentId);
  if (idx === -1) return null;
  list[idx] = { ...list[idx], status };
  await kv.put(KEYS.comments(articleId), JSON.stringify(list));
  await bumpVersionMeta(kv);
  return list[idx];
}

export async function deleteComment(
  kv: KVNamespace,
  articleId: string,
  commentId: string
): Promise<boolean> {
  const list = await getArticleComments(kv, articleId);
  const next = list.filter((c) => c.id !== commentId && c.parentId !== commentId);
  if (next.length === list.length) return false;
  await kv.put(KEYS.comments(articleId), JSON.stringify(next));
  await bumpVersionMeta(kv);
  return true;
}

// --- Media Library (KV-backed Light Media Store) ---

export async function getMediaIndex(kv: KVNamespace): Promise<MediaItem[]> {
  const list = await kv.get<MediaItem[]>(KEYS.mediaIndex, 'json');
  return Array.isArray(list) ? list : [];
}

export async function saveMediaFile(
  kv: KVNamespace,
  params: { filename: string; mimeType: string; data: ArrayBuffer }
): Promise<MediaItem> {
  const extMap: Record<string, string> = {
    'image/webp': 'webp',
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
    'image/avif': 'avif',
  };
  const ext = extMap[params.mimeType] || 'bin';
  const id = `${generateShortId('img')}.${ext}`;
  const item: MediaItem = {
    id,
    filename: params.filename.slice(0, 120),
    mimeType: params.mimeType,
    size: params.data.byteLength,
    url: `/media/${id}`,
    createdAt: new Date().toISOString(),
  };

  const index = await getMediaIndex(kv);
  const nextIndex = [item, ...index];

  await Promise.all([
    kv.put(KEYS.media(id), params.data, {
      metadata: { contentType: params.mimeType, filename: item.filename },
    }),
    kv.put(KEYS.mediaIndex, JSON.stringify(nextIndex)),
  ]);

  return item;
}

export async function getMediaBinary(
  kv: KVNamespace,
  id: string
): Promise<{ data: ArrayBuffer; contentType: string } | null> {
  const result = await kv.getWithMetadata<{ contentType?: string }>(KEYS.media(id), 'arrayBuffer');
  if (!result.value) return null;
  return {
    data: result.value,
    contentType: result.metadata?.contentType || 'application/octet-stream',
  };
}

export async function deleteMediaFile(kv: KVNamespace, id: string): Promise<boolean> {
  const index = await getMediaIndex(kv);
  const next = index.filter((m) => m.id !== id);
  if (next.length === index.length) return false;
  await Promise.all([
    kv.delete(KEYS.media(id)),
    kv.put(KEYS.mediaIndex, JSON.stringify(next)),
  ]);
  return true;
}

// --- Full Backup & Restore ---

export async function exportFullBackup(kv: KVNamespace): Promise<BackupPayload> {
  const [siteConfig, homeConfig, articlesIndex, mediaIndex] = await Promise.all([
    getSiteConfig(kv),
    getHomeConfig(kv),
    getArticlesIndex(kv),
    getMediaIndex(kv),
  ]);

  const memoLikes = await getMemoLikes(kv, homeConfig.memo.baseLikes);
  const articles: ArticleDetail[] = [];
  const stats: Record<string, ArticleStats> = {};
  const comments: Record<string, CommentItem[]> = {};

  await Promise.all(
    articlesIndex.map(async (sum) => {
      const [detail, artStats, artComments] = await Promise.all([
        getArticleById(kv, sum.id),
        getArticleStats(kv, sum.id),
        getArticleComments(kv, sum.id),
      ]);
      if (detail) articles.push(detail);
      stats[sum.id] = artStats;
      if (artComments.length > 0) comments[sum.id] = artComments;
    })
  );

  articles.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    schemaVersion: '2.0',
    exportedAt: new Date().toISOString(),
    siteConfig,
    homeConfig,
    articles,
    stats,
    memoLikes,
    comments,
    mediaIndex,
  };
}

export async function importFullBackup(kv: KVNamespace, backup: BackupPayload): Promise<{ articles: number; comments: number }> {
  // Clean old slug mappings first
  const existingIndex = await kv.get<ArticleSummary[]>(KEYS.articlesIndex, 'json');
  if (existingIndex) {
    await Promise.all(existingIndex.map((a) => kv.delete(KEYS.slug(a.slug))));
  }

  const summaries: ArticleSummary[] = [];
  let totalComments = 0;

  for (const art of backup.articles) {
    const summary = toSummary(art);
    summaries.push(summary);
    await Promise.all([
      kv.put(KEYS.article(art.id), JSON.stringify(art)),
      kv.put(KEYS.slug(art.slug), art.id),
      backup.stats?.[art.id]
        ? kv.put(KEYS.articleStats(art.id), JSON.stringify(backup.stats[art.id]))
        : Promise.resolve(),
      backup.comments?.[art.id]
        ? kv.put(KEYS.comments(art.id), JSON.stringify(backup.comments[art.id]))
        : Promise.resolve(),
    ]);
    totalComments += backup.comments?.[art.id]?.length || 0;
  }

  summaries.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  await Promise.all([
    kv.put(KEYS.siteConfig, JSON.stringify(backup.siteConfig)),
    kv.put(KEYS.homeConfig, JSON.stringify(backup.homeConfig)),
    kv.put(KEYS.articlesIndex, JSON.stringify(summaries)),
    setMemoLikes(kv, typeof backup.memoLikes === 'number' ? backup.memoLikes : backup.homeConfig.memo.baseLikes),
  ]);

  await bumpVersionMeta(kv);
  return { articles: summaries.length, comments: totalComments };
}
