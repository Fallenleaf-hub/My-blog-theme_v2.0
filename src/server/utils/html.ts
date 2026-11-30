import type { InitialPageData } from '../../shared/types';

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function safeJsonForScript(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function calculateReadingMeta(markdown: string): { wordCount: number; readingTime: string } {
  const cleaned = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_~\-|]/g, ' ')
    .trim();

  const cjkChars = (cleaned.match(/[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const latinWords = (cleaned.replace(/[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/g, ' ').match(/[a-zA-Z0-9]+/g) || []).length;
  const wordCount = cjkChars + latinWords;
  const minutes = Math.max(1, Math.ceil(cjkChars / 380 + latinWords / 220));
  return {
    wordCount,
    readingTime: `${minutes} min read`,
  };
}

export function extractPlainSummary(markdown: string, maxLen = 160): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[>*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trim()}...`;
}

export interface PageSeoMeta {
  title: string;
  description: string;
  keywords?: string;
  canonicalUrl?: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  siteName?: string;
  authorName?: string;
  publishedTime?: string;
  modifiedTime?: string;
  customHeadHtml?: string;
  jsonLd?: Record<string, unknown>;
}

export function injectPageHtml(
  templateHtml: string,
  meta: PageSeoMeta,
  initialData: InitialPageData
): string {
  const headTags: string[] = [
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
  ];

  if (meta.keywords) {
    headTags.push(`<meta name="keywords" content="${escapeHtml(meta.keywords)}" />`);
  }
  if (meta.authorName) {
    headTags.push(`<meta name="author" content="${escapeHtml(meta.authorName)}" />`);
  }
  if (meta.canonicalUrl) {
    headTags.push(`<link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />`);
  }
  headTags.push(`<link rel="alternate" type="application/rss+xml" title="${escapeHtml(meta.siteName || 'RSS')}" href="/rss.xml" />`);

  // Open Graph
  headTags.push(`<meta property="og:type" content="${meta.ogType || 'website'}" />`);
  headTags.push(`<meta property="og:title" content="${escapeHtml(meta.title)}" />`);
  headTags.push(`<meta property="og:description" content="${escapeHtml(meta.description)}" />`);
  if (meta.siteName) {
    headTags.push(`<meta property="og:site_name" content="${escapeHtml(meta.siteName)}" />`);
  }
  if (meta.canonicalUrl) {
    headTags.push(`<meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />`);
  }
  if (meta.ogImage) {
    headTags.push(`<meta property="og:image" content="${escapeHtml(meta.ogImage)}" />`);
  }
  if (meta.publishedTime) {
    headTags.push(`<meta property="article:published_time" content="${escapeHtml(meta.publishedTime)}" />`);
  }
  if (meta.modifiedTime) {
    headTags.push(`<meta property="article:modified_time" content="${escapeHtml(meta.modifiedTime)}" />`);
  }

  // Twitter Card
  headTags.push(`<meta name="twitter:card" content="${meta.ogImage ? 'summary_large_image' : 'summary'}" />`);
  headTags.push(`<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`);
  headTags.push(`<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`);
  if (meta.ogImage) {
    headTags.push(`<meta name="twitter:image" content="${escapeHtml(meta.ogImage)}" />`);
  }

  // JSON-LD
  if (meta.jsonLd) {
    headTags.push(`<script type="application/ld+json">${safeJsonForScript(meta.jsonLd)}</script>`);
  }

  // Custom head HTML from admin settings
  if (meta.customHeadHtml && meta.customHeadHtml.trim()) {
    headTags.push(meta.customHeadHtml);
  }

  let html = templateHtml.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtml(meta.title)}</title>`
  );

  html = html.replace('<!--SEO_HEAD-->', headTags.join('\n    '));
  html = html.replace(
    '<!--INITIAL_DATA-->',
    `<script>window.__INITIAL_DATA__ = ${safeJsonForScript(initialData)};</script>`
  );

  return html;
}
