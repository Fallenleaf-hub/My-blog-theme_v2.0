// Shared TypeScript contracts for LeafBlog v2.0 (Client & Worker)

export interface NavItem {
  id: string;
  label: string;
  href: string;
  external?: boolean;
}

export interface SocialLink {
  id: string;
  platform: 'github' | 'twitter' | 'email' | 'rss' | 'custom';
  label: string;
  url: string;
}

export interface SiteConfig {
  siteName: string;
  browserTitle: string;
  monogram: string;
  logoUrl: string;
  subtitle: string;
  siteUrl: string;
  siteDescription: string;
  keywords: string;
  authorName: string;
  navItems: NavItem[];
  socialLinks: SocialLink[];
  footerText: string;
  icpRecord: string;
  copyrightNotice: string;
  postsPerPage: number;
  commentsEnabled: boolean;
  commentModeration: 'manual' | 'auto';
  customHeadHtml: string;
  customFooterHtml: string;
}

export interface PipelineStep {
  name: string;
  active: boolean;
}

export interface GearItem {
  name: string;
  tag: string;
  url?: string;
}

export interface PulseMetric {
  label: string;
  value: string;
}

export interface HomeModulesToggle {
  identity: boolean;
  starProject: boolean;
  gear: boolean;
  memo: boolean;
  pulse: boolean;
}

export interface HomeLayoutConfig {
  modules: HomeModulesToggle;
  identity: {
    avatar: string;
    name: string;
    slogan: string;
    bio: string;
    status: string;
    tags: string[];
  };
  starProject: {
    eyebrow: string;
    title: string;
    stars: number;
    githubRepo: string;
    syncGithubStars: boolean;
    description: string;
    pipelineSteps: PipelineStep[];
    pipelineStatus: string;
    pipelineSubtext: string;
    tags: string[];
    drawerDetail: {
      subtitle: string;
      painPoint: string;
      features: string[];
      demoUrl: string;
      repoUrl: string;
    };
  };
  gear: {
    title: string;
    subtitle: string;
    items: GearItem[];
    footerNote: string;
  };
  memo: {
    content: string;
    meta: string;
    baseLikes: number;
  };
  pulse: {
    title: string;
    yearTag: string;
    githubUsername: string;
    syncGithub: boolean;
    metrics: PulseMetric[];
    heatmap: number[];
  };
}

export interface GitHubSyncCache {
  stars?: number;
  commits?: number;
  activeRepos?: number;
  heatmap?: number[];
  fetchedAt: string;
  source: 'github' | 'manual';
  error?: string;
}

export type ArticleStatus = 'published' | 'draft';
export type SitemapChangeFreq = 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';

export interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  coverImg: string;
  readingTime: string;
  wordCount: number;
  priority: number;
  changefreq: SitemapChangeFreq;
  status: ArticleStatus;
  commentsEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleDetail extends ArticleSummary {
  contentMd: string;
}

export interface ArticleStats {
  views: number;
  likes: number;
}

export type CommentStatus = 'pending' | 'approved';

export interface CommentItem {
  id: string;
  articleId: string;
  parentId?: string;
  author: string;
  email?: string;
  emailHash: string;
  website?: string;
  content: string;
  isAdmin: boolean;
  status: CommentStatus;
  createdAt: string;
}

export type PublicCommentItem = Omit<CommentItem, 'email'>;

export interface AdminCommentRecord {
  articleId: string;
  articleTitle: string;
  articleSlug: string;
  comment: CommentItem;
}

export interface MediaItem {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  url: string;
  createdAt: string;
}

export interface HomeBootstrapData {
  siteConfig: SiteConfig;
  homeConfig: HomeLayoutConfig;
  articles: ArticleSummary[];
  githubCache: GitHubSyncCache | null;
  memoLikes: number;
}

export interface ArticlePageData {
  siteConfig: SiteConfig;
  article: ArticleDetail;
  stats: ArticleStats;
  comments: PublicCommentItem[];
  newer: Pick<ArticleSummary, 'id' | 'slug' | 'title'> | null;
  older: Pick<ArticleSummary, 'id' | 'slug' | 'title'> | null;
}

export interface InitialPageData {
  page: 'home' | 'article' | 'other';
  home?: HomeBootstrapData;
  article?: ArticlePageData;
}

export interface SystemStatus {
  version: number;
  kvConnected: boolean;
  articleCount: number;
  publishedCount: number;
  draftCount: number;
  pendingCommentCount: number;
  mediaCount: number;
  mediaTotalBytes: number;
  dailyPublicWrites: number;
  dailyPublicWriteSoftLimit: number;
  viewWriteDegraded: boolean;
  zonePurgeConfigured: boolean;
  githubTokenConfigured: boolean;
}

export interface BackupPayload {
  schemaVersion: '2.0';
  exportedAt: string;
  siteConfig: SiteConfig;
  homeConfig: HomeLayoutConfig;
  articles: ArticleDetail[];
  stats: Record<string, ArticleStats>;
  memoLikes: number;
  comments: Record<string, CommentItem[]>;
  mediaIndex: MediaItem[];
}
