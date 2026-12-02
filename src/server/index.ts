import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { ArticlePageData, HomeBootstrapData, InitialPageData } from '../shared/types';
import { getAuthSecret, SESSION_COOKIE_NAME } from './middleware/auth';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { publicRoutes } from './routes/public';
import { seoAndMediaRoutes } from './routes/seo';
import {
  buildVersionedCacheKey,
  getEdgeCachedResponse,
  putEdgeCachedResponse,
} from './services/cache';
import {
  getArticleBySlug,
  getArticleComments,
  getArticlesIndex,
  getArticleStats,
  getGitHubCache,
  getHomeConfig,
  getMemoLikes,
  getSiteConfig,
  getVersionMeta,
  toPublicComments,
} from './services/kv';
import type { AppContextEnv } from './types';
import { verifySessionJwt } from './utils/crypto';
import { injectPageHtml } from './utils/html';

const app = new Hono<AppContextEnv>();

// Security headers for HTML & API responses
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
});

// API Routes
app.route('/api/auth', authRoutes);
app.route('/api/public', publicRoutes);
app.route('/api/admin', adminRoutes);

// SEO & Media Routes (/sitemap.xml, /robots.txt, /rss.xml, /media/:id)
app.route('/', seoAndMediaRoutes);

async function fetchIndexTemplate(assets: Fetcher, reqUrl: string): Promise<string | null> {
  const indexUrl = new URL('/index.html', reqUrl);
  const res = await assets.fetch(new Request(indexUrl.toString(), { method: 'GET' }));
  if (!res.ok) return null;
  return res.text();
}

function resolveOrigin(siteUrl: string, reqUrl: string): string {
  if (siteUrl && /^https?:\/\//i.test(siteUrl.trim())) {
    return siteUrl.trim().replace(/\/+$/, '');
  }
  const u = new URL(reqUrl);
  return `${u.protocol}//${u.host}`;
}

function toAbsoluteUrl(maybeRelative: string, origin: string): string | undefined {
  if (!maybeRelative) return undefined;
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  if (maybeRelative.startsWith('/')) return `${origin}${maybeRelative}`;
  return `${origin}/${maybeRelative}`;
}

// Edge-injected Homepage (/)
app.get('/', async (c) => {
  const kv = c.env.LEAFBLOG_KV;
  const versionMeta = await getVersionMeta(kv);
  const cacheKey = buildVersionedCacheKey(c.req.url, versionMeta.v);

  const cached = await getEdgeCachedResponse(cacheKey);
  if (cached) {
    return cached;
  }

  const [templateHtml, siteConfig, homeConfig, allArticles, githubCache] = await Promise.all([
    fetchIndexTemplate(c.env.ASSETS, c.req.url),
    getSiteConfig(kv),
    getHomeConfig(kv),
    getArticlesIndex(kv),
    getGitHubCache(kv),
  ]);

  if (!templateHtml) {
    return c.text('Frontend assets not built yet', 503);
  }

  const memoLikes = await getMemoLikes(kv, homeConfig.memo.baseLikes);
  const publishedArticles = allArticles.filter((a) => a.status === 'published');
  const origin = resolveOrigin(siteConfig.siteUrl, c.req.url);

  const homeData: HomeBootstrapData = {
    siteConfig,
    homeConfig,
    articles: publishedArticles,
    githubCache,
    memoLikes,
  };

  const initialData: InitialPageData = {
    page: 'home',
    home: homeData,
  };

  const homeTitle =
    siteConfig.browserTitle?.trim() ||
    `${siteConfig.siteName}${siteConfig.subtitle ? ` · ${siteConfig.subtitle}` : ''}`;

  const html = injectPageHtml(
    templateHtml,
    {
      title: homeTitle,
      description: siteConfig.siteDescription,
      keywords: siteConfig.keywords,
      canonicalUrl: `${origin}/`,
      ogType: 'website',
      ogImage: toAbsoluteUrl(homeConfig.identity.avatar || siteConfig.logoUrl, origin),
      siteName: siteConfig.siteName,
      authorName: siteConfig.authorName,
      customHeadHtml: siteConfig.customHeadHtml,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: siteConfig.siteName,
        url: `${origin}/`,
        description: siteConfig.siteDescription,
      },
    },
    initialData
  );

  const response = new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
      'X-LeafBlog-Cache-Version': String(versionMeta.v),
    },
  });

  try {
    c.executionCtx.waitUntil(putEdgeCachedResponse(cacheKey, response));
  } catch {
    // ignore outside worker execution context
  }

  return response;
});

// Edge-injected Article Detail Page (/article/:slug)
app.get('/article/:slug', async (c) => {
  const slug = c.req.param('slug');
  const kv = c.env.LEAFBLOG_KV;
  const versionMeta = await getVersionMeta(kv);

  const token = getCookie(c, SESSION_COOKIE_NAME);
  const isAdmin = token ? Boolean(await verifySessionJwt(token, getAuthSecret(c.env))) : false;

  const cacheKey = buildVersionedCacheKey(c.req.url, versionMeta.v);
  if (!isAdmin) {
    const cached = await getEdgeCachedResponse(cacheKey);
    if (cached) return cached;
  }

  const [templateHtml, siteConfig, article, allArticles] = await Promise.all([
    fetchIndexTemplate(c.env.ASSETS, c.req.url),
    getSiteConfig(kv),
    getArticleBySlug(kv, slug),
    getArticlesIndex(kv),
  ]);

  if (!templateHtml) {
    return c.text('Frontend assets not built yet', 503);
  }

  const tabSiteTitle = siteConfig.browserTitle?.trim() || siteConfig.siteName;

  if (!article || (article.status !== 'published' && !isAdmin)) {
    const notFoundHtml = injectPageHtml(
      templateHtml,
      {
        title: `404 · ${tabSiteTitle}`,
        description: '请求的页面不存在',
        siteName: tabSiteTitle,
      },
      { page: 'other' }
    );
    return new Response(notFoundHtml, {
      status: 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  const [stats, comments] = await Promise.all([
    getArticleStats(kv, article.id),
    getArticleComments(kv, article.id),
  ]);

  const published = allArticles.filter((a) => a.status === 'published');
  const currentIdx = published.findIndex((a) => a.id === article.id);
  const newer = currentIdx > 0 ? published[currentIdx - 1] : null;
  const older = currentIdx >= 0 && currentIdx < published.length - 1 ? published[currentIdx + 1] : null;

  const articleData: ArticlePageData = {
    siteConfig,
    article,
    stats,
    comments: toPublicComments(comments),
    newer: newer ? { id: newer.id, slug: newer.slug, title: newer.title } : null,
    older: older ? { id: older.id, slug: older.slug, title: older.title } : null,
  };

  const origin = resolveOrigin(siteConfig.siteUrl, c.req.url);
  const canonicalUrl = `${origin}/article/${encodeURIComponent(article.slug)}`;

  const html = injectPageHtml(
    templateHtml,
    {
      title: `${article.title} · ${tabSiteTitle}`,
      description: article.summary || article.title,
      keywords: [article.category, ...article.tags].join(', '),
      canonicalUrl,
      ogType: 'article',
      ogImage: toAbsoluteUrl(article.coverImg || siteConfig.logoUrl, origin),
      siteName: siteConfig.siteName,
      authorName: siteConfig.authorName,
      publishedTime: article.createdAt,
      modifiedTime: article.updatedAt,
      customHeadHtml: siteConfig.customHeadHtml,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: article.title,
        description: article.summary,
        datePublished: article.createdAt,
        dateModified: article.updatedAt,
        author: { '@type': 'Person', name: siteConfig.authorName },
        url: canonicalUrl,
      },
    },
    { page: 'article', article: articleData }
  );

  const response = new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': isAdmin
        ? 'private, no-store'
        : 'public, max-age=60, stale-while-revalidate=300',
      'X-LeafBlog-Cache-Version': String(versionMeta.v),
    },
  });

  if (!isAdmin) {
    try {
      c.executionCtx.waitUntil(putEdgeCachedResponse(cacheKey, response));
    } catch {
      // ignore outside worker execution context
    }
  }

  return response;
});

// Fallback to Workers Static Assets (SPA routes like /admin, /login, static JS/CSS)
app.all('*', async (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
