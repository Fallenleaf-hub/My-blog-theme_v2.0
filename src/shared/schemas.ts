import { z } from 'zod';

export const navItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(40),
  href: z.string().min(1).max(300),
  external: z.boolean().optional(),
});

export const socialLinkSchema = z.object({
  id: z.string().min(1),
  platform: z.enum(['github', 'twitter', 'email', 'rss', 'custom']),
  label: z.string().min(1).max(40),
  url: z.string().max(300),
});

export const siteConfigSchema = z.object({
  siteName: z.string().min(1).max(80),
  browserTitle: z.string().max(100).default('落叶小屋'),
  monogram: z.string().min(1).max(4),
  logoUrl: z.string().max(500).default(''),
  subtitle: z.string().max(40).default(''),
  siteUrl: z.string().max(300).default(''),
  siteDescription: z.string().max(300).default(''),
  keywords: z.string().max(300).default(''),
  authorName: z.string().min(1).max(60),
  navItems: z.array(navItemSchema).max(12),
  socialLinks: z.array(socialLinkSchema).max(12),
  footerText: z.string().max(300).default(''),
  icpRecord: z.string().max(120).default(''),
  copyrightNotice: z.string().max(400).default(''),
  postsPerPage: z.number().int().min(3).max(50).default(10),
  commentsEnabled: z.boolean().default(true),
  commentModeration: z.enum(['manual', 'auto']).default('manual'),
  customHeadHtml: z.string().max(8000).default(''),
  customFooterHtml: z.string().max(8000).default(''),
});

export const homeLayoutConfigSchema = z.object({
  modules: z.object({
    identity: z.boolean(),
    starProject: z.boolean(),
    gear: z.boolean(),
    memo: z.boolean(),
    pulse: z.boolean(),
  }),
  identity: z.object({
    avatar: z.string().max(500).default(''),
    name: z.string().min(1).max(60),
    slogan: z.string().max(200),
    bio: z.string().max(600),
    status: z.string().max(120),
    tags: z.array(z.string().max(40)).max(12),
  }),
  starProject: z.object({
    eyebrow: z.string().max(60),
    title: z.string().max(120),
    stars: z.number().int().min(0).max(9999999),
    githubRepo: z.string().max(120).default(''),
    syncGithubStars: z.boolean().default(false),
    description: z.string().max(500),
    pipelineSteps: z.array(z.object({
      name: z.string().min(1).max(40),
      active: z.boolean(),
    })).max(8),
    pipelineStatus: z.string().max(120),
    pipelineSubtext: z.string().max(200),
    tags: z.array(z.string().max(40)).max(10),
    drawerDetail: z.object({
      subtitle: z.string().max(200),
      painPoint: z.string().max(2000),
      features: z.array(z.string().max(300)).max(12),
      demoUrl: z.string().max(500).default(''),
      repoUrl: z.string().max(500).default(''),
    }),
  }),
  gear: z.object({
    title: z.string().max(80),
    subtitle: z.string().max(120),
    items: z.array(z.object({
      name: z.string().min(1).max(80),
      tag: z.string().max(30),
      url: z.string().max(500).optional(),
    })).max(20),
    footerNote: z.string().max(160),
  }),
  memo: z.object({
    content: z.string().max(1000),
    meta: z.string().max(120),
    baseLikes: z.number().int().min(0).max(9999999),
  }),
  pulse: z.object({
    title: z.string().max(80),
    yearTag: z.string().max(40),
    githubUsername: z.string().max(60).default(''),
    syncGithub: z.boolean().default(false),
    metrics: z.array(z.object({
      label: z.string().min(1).max(40),
      value: z.string().min(1).max(40),
    })).min(1).max(4),
    heatmap: z.array(z.number().int().min(0).max(4)).max(371),
  }),
});

export const articleInputSchema = z.object({
  slug: z.string().min(1).max(120).regex(/^[a-zA-Z0-9\u4e00-\u9fa5_-]+$/, 'Slug 仅支持字母、数字、中文、连字符和下划线'),
  title: z.string().min(1).max(200),
  summary: z.string().max(600).default(''),
  contentMd: z.string().min(1),
  category: z.string().min(1).max(40).default('技术折腾'),
  tags: z.array(z.string().max(40)).max(15).default([]),
  coverImg: z.string().max(500).default(''),
  priority: z.number().min(0.1).max(1.0).default(0.7),
  changefreq: z.enum(['always', 'hourly', 'daily', 'weekly', 'monthly', 'yearly', 'never']).default('weekly'),
  status: z.enum(['published', 'draft']).default('published'),
  commentsEnabled: z.boolean().default(true),
  createdAt: z.string().optional(),
});

export const commentInputSchema = z.object({
  author: z.string().trim().min(1, '请输入昵称').max(40),
  email: z.string().trim().email('邮箱格式不正确').max(120).optional().or(z.literal('')),
  website: z.string().trim().max(240).optional().or(z.literal('')),
  content: z.string().trim().min(1, '评论内容不能为空').max(1000, '评论最多 1000 字'),
  parentId: z.string().max(64).optional(),
  hp: z.string().max(100).optional(), // Honeypot field
});

export const adminReplySchema = z.object({
  content: z.string().trim().min(1).max(1000),
});

export const loginInputSchema = z.object({
  password: z.string().min(1),
  remember: z.boolean().optional().default(true),
});
