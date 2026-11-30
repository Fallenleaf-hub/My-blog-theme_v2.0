import { Hono } from 'hono';
import { getArticlesIndex, getMediaBinary, getSiteConfig } from '../services/kv';
import type { AppContextEnv } from '../types';
import { escapeXml } from '../utils/html';

export const seoAndMediaRoutes = new Hono<AppContextEnv>();

function resolveBaseUrl(siteUrl: string, reqUrl: string): string {
  if (siteUrl && /^https?:\/\//i.test(siteUrl.trim())) {
    return siteUrl.trim().replace(/\/+$/, '');
  }
  const parsed = new URL(reqUrl);
  return `${parsed.protocol}//${parsed.host}`;
}

seoAndMediaRoutes.get('/robots.txt', async (c) => {
  const site = await getSiteConfig(c.env.LEAFBLOG_KV);
  const baseUrl = resolveBaseUrl(site.siteUrl, c.req.url);
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/',
    'Disallow: /login',
    'Disallow: /api/',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ].join('\n');

  c.header('Content-Type', 'text/plain; charset=utf-8');
  c.header('Cache-Control', 'public, max-age=3600');
  return c.body(body);
});

seoAndMediaRoutes.get('/sitemap.xml', async (c) => {
  const kv = c.env.LEAFBLOG_KV;
  const [site, articles] = await Promise.all([getSiteConfig(kv), getArticlesIndex(kv)]);
  const baseUrl = resolveBaseUrl(site.siteUrl, c.req.url);
  const published = articles.filter((a) => a.status === 'published');

  const urls: string[] = [
    `  <url>
    <loc>${escapeXml(baseUrl)}/</loc>
    <lastmod>${new Date().toISOString()}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`,
  ];

  for (const art of published) {
    urls.push(`  <url>
    <loc>${escapeXml(`${baseUrl}/article/${encodeURIComponent(art.slug)}`)}</loc>
    <lastmod>${escapeXml(art.updatedAt || art.createdAt)}</lastmod>
    <changefreq>${escapeXml(art.changefreq || 'weekly')}</changefreq>
    <priority>${(art.priority ?? 0.7).toFixed(1)}</priority>
  </url>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;

  c.header('Content-Type', 'application/xml; charset=utf-8');
  c.header('Cache-Control', 'public, max-age=600');
  return c.body(xml);
});

seoAndMediaRoutes.get('/rss.xml', async (c) => {
  const kv = c.env.LEAFBLOG_KV;
  const [site, articles] = await Promise.all([getSiteConfig(kv), getArticlesIndex(kv)]);
  const baseUrl = resolveBaseUrl(site.siteUrl, c.req.url);
  const published = articles.filter((a) => a.status === 'published').slice(0, 20);

  const itemsXml = published
    .map((art) => {
      const link = `${baseUrl}/article/${encodeURIComponent(art.slug)}`;
      const pubDate = new Date(art.createdAt || Date.now()).toUTCString();
      return `    <item>
      <title>${escapeXml(art.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <category>${escapeXml(art.category)}</category>
      <description>${escapeXml(art.summary || art.title)}</description>
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(site.siteName)}</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>${escapeXml(site.siteDescription)}</description>
    <language>zh-CN</language>
    <atom:link href="${escapeXml(`${baseUrl}/rss.xml`)}" rel="self" type="application/rss+xml" />
    <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${itemsXml}
  </channel>
</rss>`;

  c.header('Content-Type', 'application/rss+xml; charset=utf-8');
  c.header('Cache-Control', 'public, max-age=600');
  return c.body(xml);
});

seoAndMediaRoutes.get('/media/:id', async (c) => {
  const id = c.req.param('id');
  if (!/^[a-zA-Z0-9._-]+$/.test(id)) {
    return c.text('Invalid media id', 400);
  }

  const file = await getMediaBinary(c.env.LEAFBLOG_KV, id);
  if (!file) {
    return c.text('Media not found', 404);
  }

  const headers = new Headers();
  headers.set('Content-Type', file.contentType);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('X-Content-Type-Options', 'nosniff');
  if (file.contentType === 'image/svg+xml') {
    headers.set('Content-Security-Policy', "default-src 'none'; sandbox");
  }

  return new Response(file.data, { status: 200, headers });
});
