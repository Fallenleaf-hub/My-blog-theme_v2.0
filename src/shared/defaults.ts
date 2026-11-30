import type { ArticleDetail, HomeLayoutConfig, SiteConfig } from './types';

function generateDefaultHeatmap(): number[] {
  // 24 weeks x 7 days = 168 deterministic activity cells
  const cells: number[] = [];
  for (let i = 0; i < 168; i++) {
    const wave = Math.sin(i * 0.43) + Math.cos(i * 0.19);
    if (wave > 1.2) cells.push(4);
    else if (wave > 0.55) cells.push(3);
    else if (wave > -0.1) cells.push(2);
    else if (wave > -0.8) cells.push(1);
    else cells.push(0);
  }
  return cells;
}

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  siteName: 'Fallenleaf',
  monogram: 'FL',
  logoUrl: '',
  subtitle: 'Craft',
  siteUrl: '',
  siteDescription: '探索端到端智能体工程、Local-First 架构与高完成度独立数字产品的个人极客博客。',
  keywords: 'LeafBlog, Cloudflare Workers, AI Agent, Local-First, 独立开发, 极客博客',
  authorName: 'Fallenleaf',
  navItems: [
    { id: 'nav-about', label: 'About', href: '/#about' },
    { id: 'nav-projects', label: 'Projects', href: '/#projects' },
    { id: 'nav-lab', label: 'Lab', href: '/#lab' },
    { id: 'nav-writing', label: 'Writing', href: '/#writing' },
    { id: 'nav-rss', label: 'RSS', href: '/rss.xml', external: true },
  ],
  socialLinks: [
    { id: 'soc-gh', platform: 'github', label: 'GitHub', url: 'https://github.com' },
    { id: 'soc-x', platform: 'twitter', label: 'X / Twitter', url: 'https://x.com' },
    { id: 'soc-rss', platform: 'rss', label: 'RSS', url: '/rss.xml' },
  ],
  footerText: '© 2026 Fallenleaf. Crafted with Apple & Craft Aesthetic.',
  icpRecord: '',
  copyrightNotice: '本文采用 CC BY-NC-SA 4.0 许可协议，转载请注明出处与原文永久链接。',
  postsPerPage: 10,
  commentsEnabled: true,
  commentModeration: 'manual',
  customHeadHtml: '',
  customFooterHtml: '',
};

export const DEFAULT_HOME_CONFIG: HomeLayoutConfig = {
  modules: {
    identity: true,
    starProject: true,
    gear: true,
    memo: true,
    pulse: true,
  },
  identity: {
    avatar: '',
    name: 'Fallenleaf',
    slogan: 'Geek, Maker &\nDigital Nomad',
    bio: '探索端到端智能体工程、Local-First 架构与高完成度独立数字产品。坚信优雅的代码与克制的美学能够塑造更具确定性的心流体验。',
    status: '正在折腾 Multi-Agent 系统 & 独立产品',
    tags: ['📍 杭州 / 远程', 'Rust & TS', 'Local-First', 'Open for Collab'],
  },
  starProject: {
    eyebrow: 'STAR INDIE PRODUCT',
    title: 'AutoAgent Hub / FlowCraft',
    stars: 2400,
    githubRepo: '',
    syncGithubStars: false,
    description: '下一代开源端到端智能体编排工作台，专为本地优先与多智能体拓扑协作打造。',
    pipelineSteps: [
      { name: 'Intent Parser', active: false },
      { name: 'Topology Router', active: true },
      { name: 'WASM Sandbox', active: false },
    ],
    pipelineStatus: 'flowcraft-daemon · latency 14ms',
    pipelineSubtext: '[OK] Subagents: 3 active · CRDT state synced · 0 memory leaks',
    tags: ['React 19', 'Rust (Tauri)', 'Multi-Agent'],
    drawerDetail: {
      subtitle: '下一代开源端到端本地优先多智能体编排工作台',
      painPoint: '传统的云端 Agent 平台面临数据隐私不可控、网络延迟过高以及厂商深度锁定的三大瓶颈。FlowCraft 的设计哲学是：“推理在边端，状态归本地”。以 Rust 打造核心微运行时，结合 WebAssembly 实现绝对安全隔离的自主工具调用。',
      features: [
        '极致轻量与零依赖冷启动：基于 Tauri 2.0 构建，待机内存小于 45MB。',
        'WebAssembly 隔离沙箱：工具代码在受限沙箱内运行，严防本地误操作。',
        'CRDT 多端协同：局域网基于 mDNS 自动发现，多端画布零冲突共同编排。',
      ],
      demoUrl: '',
      repoUrl: 'https://github.com',
    },
  },
  gear: {
    title: '装备与日常栈',
    subtitle: '心流工具链与硬件套件',
    items: [
      { name: 'MacBook Pro M3 Max', tag: 'Main' },
      { name: 'HHKB Studio 静电容', tag: 'Input' },
      { name: 'Raycast + Linear', tag: 'Daily' },
      { name: 'Gemini & Claude', tag: 'Thinker' },
    ],
    footerNote: '⚡ 100% 本地优先纯净工作流',
  },
  memo: {
    content: '软件设计不仅是代码的堆叠，更是对复杂性的优雅驯服。把一件小工具打磨到心流状态，是极客最纯粹的浪漫。',
    meta: '刚刚 · 杭州',
    baseLikes: 42,
  },
  pulse: {
    title: '代码活跃与工程沉淀',
    yearTag: '2026 年度统计',
    githubUsername: '',
    syncGithub: false,
    metrics: [
      { label: '年度提交数', value: '1,842' },
      { label: '构建成功率', value: '99.8%' },
      { label: '活跃项目', value: '3' },
    ],
    heatmap: generateDefaultHeatmap(),
  },
};

export const DEFAULT_SEED_ARTICLES: ArticleDetail[] = [
  {
    id: 'seed-01',
    slug: 'welcome-to-leafblog-v2',
    title: 'LeafBlog v2.0：用 Cloudflare Workers + KV 重塑 Apple Bento 极客博客',
    summary: '抛开笨重的传统数据库与构建脚本，如何基于 Cloudflare Workers、KV 与 React 19 打造全量可视化可配置、自带轻媒体库与原生评论的现代极客博客。',
    contentMd: `# LeafBlog v2.0：用 Cloudflare Workers + KV 重塑极客博客

欢迎来到全新的 **LeafBlog v2.0**！这篇示例文章展示了完整的 Markdown 增强排版、数学公式、流程图以及代码高亮能力，你可以随时进入 \`/admin\` 后台编辑或删除它。

## 01. 核心架构一览

LeafBlog v2.0 采用单仓一体化架构，前后端同时运行在 Cloudflare 全球边缘节点之上：

\`\`\`mermaid
flowchart LR
  User["访客 / 搜索引擎"] --> Edge["Cloudflare Workers (Hono)"]
  Edge --> Cache["Edge Cache API (版本号失效)"]
  Edge --> Assets["Workers Static Assets (React 19)"]
  Edge --> KV["Cloudflare KV (配置/文章/评论/媒体)"]
\`\`\`

## 02. 优雅的排版与数学公式

在算法分析与信息熵建模中，香农熵（Shannon Entropy）用于衡量系统的不确定性：

$$
H(X) = -\\sum_{i=1}^{n} P(x_i) \\log_2 P(x_i)
$$

同样支持行内公式，例如边缘延迟目标 $T_{\\text{TTFB}} < 100\\text{ms}$。

## 03. 代码块与一键复制

\`\`\`typescript
export async function verifySession(token: string, secret: string): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  // Web Crypto HMAC-SHA256 verification on Cloudflare Edge
  return true;
}
\`\`\`

> 「好的工具应当隐于无形——前台所见的一切文字、卡片与图片，皆可在 Bento Studio 中随手雕琢，保存即全球生效。」

## 04. 开始你的创作

1. 访问 \`/login\` 登录 **Bento Studio CMS**；
2. 在「主页模块编辑」中定制你的个人头像、Slogan、代表项目与装备清单；
3. 在「文章管理」中新建你的第一篇原创博文，支持直接粘贴截图自动压缩为 WebP 上传。`,
    category: '技术折腾',
    tags: ['Cloudflare', 'Workers', 'React 19', 'Bento UI'],
    coverImg: '',
    readingTime: '3 min read',
    wordCount: 520,
    priority: 0.9,
    changefreq: 'weekly',
    status: 'published',
    commentsEnabled: true,
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
  },
];
