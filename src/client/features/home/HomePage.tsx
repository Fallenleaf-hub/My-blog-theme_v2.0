import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Github,
  Heart,
  Search,
  Sparkles,
  Star,
  Terminal,
  X,
} from 'lucide-react';
import type { HomeBootstrapData } from '../../../shared/types';
import { Footer } from '../../components/Footer';
import { Navbar } from '../../components/Navbar';
import { ScrollToTop } from '../../components/ScrollToTop';
import { apiFetch, consumeInitialData } from '../../lib/api';
import { Link } from '../../lib/router';
import { useToast } from '../../lib/toast';

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

export function HomePage() {
  const { showToast } = useToast();
  const [data, setData] = useState<HomeBootstrapData | null>(() => {
    const init = consumeInitialData();
    return init?.page === 'home' && init.home ? init.home : null;
  });
  const [loading, setLoading] = useState(!data);
  const [projectModalOpen, setProjectModalOpen] = useState(false);

  // Memo like state
  const [memoLikes, setMemoLikes] = useState<number>(data?.memoLikes ?? 0);
  const [memoLiked, setMemoLiked] = useState(false);

  // Writing search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [visibleCount, setVisibleCount] = useState<number>(data?.siteConfig.postsPerPage || 10);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (data) {
      setMemoLikes(data.memoLikes);
      setVisibleCount(data.siteConfig.postsPerPage || 10);
      document.title =
        data.siteConfig.browserTitle?.trim() ||
        `${data.siteConfig.siteName}${data.siteConfig.subtitle ? ` · ${data.siteConfig.subtitle}` : ''}`;
      return;
    }
    let active = true;
    apiFetch<{ success: boolean; data: HomeBootstrapData }>('/api/public/bootstrap')
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setMemoLikes(res.data.memoLikes);
        setVisibleCount(res.data.siteConfig.postsPerPage || 10);
      })
      .catch((err) => {
        if (active) showToast(err.message || '加载首页失败', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [data, showToast]);

  useEffect(() => {
    try {
      if (localStorage.getItem('leafblog-memo-liked') === '1') {
        setMemoLiked(true);
      }
    } catch {
      // ignore
    }
  }, []);

  // Keyboard shortcuts: '/' to focus search, 'Escape' to close modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape' && projectModalOpen) {
        setProjectModalOpen(false);
        return;
      }
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [projectModalOpen]);

  const categories = useMemo(() => {
    if (!data) return ['全部'];
    const set = new Set<string>();
    for (const a of data.articles) {
      if (a.category) set.add(a.category);
    }
    return ['全部', ...Array.from(set)];
  }, [data]);

  const filteredArticles = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.articles.filter((art) => {
      if (selectedCategory !== '全部' && art.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q) ||
        art.category.toLowerCase().includes(q) ||
        art.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [data, searchQuery, selectedCategory]);

  const handleLikeMemo = async () => {
    if (memoLiked) {
      showToast('你已经赞过这条随想啦', 'info');
      return;
    }
    setMemoLiked(true);
    setMemoLikes((v) => v + 1);
    try {
      const res = await apiFetch<{ success: boolean; likes: number }>('/api/public/memo/like', {
        method: 'POST',
      });
      setMemoLikes(res.likes);
      try {
        localStorage.setItem('leafblog-memo-liked', '1');
      } catch {
        // ignore
      }
    } catch (err) {
      setMemoLiked(false);
      setMemoLikes((v) => Math.max(0, v - 1));
      showToast(err instanceof Error ? err.message : '点赞失败', 'error');
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-sm animate-pulse" style={{ color: 'var(--muted)' }}>
          Loading Craft Space...
        </div>
      </div>
    );
  }

  const { siteConfig, homeConfig, githubCache } = data;
  const { modules, identity, starProject, gear, memo, pulse } = homeConfig;

  const displayStars =
    starProject.syncGithubStars && typeof githubCache?.stars === 'number'
      ? githubCache.stars
      : starProject.stars;

  const displayHeatmap =
    pulse.syncGithub && Array.isArray(githubCache?.heatmap) && githubCache.heatmap.length > 0
      ? githubCache.heatmap
      : pulse.heatmap;

  const displayMetrics = pulse.metrics
    .filter((m) => m.label.trim() !== '构建成功率')
    .map((m, idx) => {
      if (!pulse.syncGithub || !githubCache) return m;
      if (idx === 0 && typeof githubCache.commits === 'number') {
        return { ...m, value: githubCache.commits.toLocaleString() };
      }
      if (idx === 1 && typeof githubCache.activeRepos === 'number') {
        return { ...m, value: String(githubCache.activeRepos) };
      }
      return m;
    });

  const anyBentoEnabled = Object.values(modules).some(Boolean);
  const displayedArticles = filteredArticles.slice(0, visibleCount);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar siteConfig={siteConfig} />

      <main className="flex-1 w-full max-w-[1060px] mx-auto px-5 sm:px-6 pt-8 sm:pt-12">
        {/* ─── Bento Hero Grid (5 configurable modules) ─── */}
        {anyBentoEnabled ? (
          <section id="about" className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Card A: Identity */}
            {modules.identity ? (
              <article
                className={`bento-card p-7 sm:p-8 flex flex-col justify-between gap-6 ${
                  modules.starProject ? 'md:col-span-7' : 'md:col-span-12'
                }`}
              >
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-3.5">
                      {identity.avatar ? (
                        <img
                          src={identity.avatar}
                          alt={identity.name}
                          className="w-12 h-12 rounded-2xl object-cover border"
                          style={{ borderColor: 'var(--card-border)' }}
                        />
                      ) : (
                        <div
                          className="w-12 h-12 rounded-2xl flex items-center justify-center text-base font-bold"
                          style={{ background: 'var(--fg)', color: 'var(--bg)' }}
                        >
                          {siteConfig.monogram || 'FL'}
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-[15px]" style={{ color: 'var(--fg)' }}>
                          {identity.name}
                        </div>
                        <div className="text-xs" style={{ color: 'var(--muted)' }}>
                          {siteConfig.siteName}
                        </div>
                      </div>
                    </div>

                    {identity.status ? (
                      <div
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border"
                        style={{
                          background: 'var(--success-soft)',
                          borderColor: 'var(--card-border)',
                          color: 'var(--fg)',
                        }}
                      >
                        <span className="w-2 h-2 rounded-full status-dot-live shrink-0" />
                        <span>{identity.status}</span>
                      </div>
                    ) : null}
                  </div>

                  <div>
                    <h1 className="text-3xl sm:text-[40px] font-bold leading-[1.12] tracking-tight whitespace-pre-line">
                      {identity.slogan}
                    </h1>
                    <p className="mt-4 text-[15px] leading-relaxed" style={{ color: 'var(--muted)' }}>
                      {identity.bio}
                    </p>
                  </div>
                </div>

                {identity.tags.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-2">
                    {identity.tags.map((tag, i) => (
                      <span
                        key={`${tag}-${i}`}
                        className="px-3 py-1 rounded-full text-xs font-medium border"
                        style={{
                          background: 'var(--card-bg-subtle)',
                          borderColor: 'var(--card-border)',
                          color: 'var(--fg-2)',
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}
              </article>
            ) : null}

            {/* Card B: Star Indie Project */}
            {modules.starProject ? (
              <article
                id="projects"
                onClick={() => setProjectModalOpen(true)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setProjectModalOpen(true);
                  }
                }}
                className={`bento-card bento-card-interactive p-7 flex flex-col justify-between gap-5 cursor-pointer text-left ${
                  modules.identity ? 'md:col-span-5' : 'md:col-span-12'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-widest"
                      style={{ color: 'var(--accent)' }}
                    >
                      {starProject.eyebrow}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium"
                      style={{ background: 'var(--card-bg-subtle)', color: 'var(--fg-2)' }}
                    >
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{formatCount(displayStars)}</span>
                    </span>
                  </div>

                  <h2 className="text-xl font-bold tracking-tight">{starProject.title}</h2>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--muted)' }}>
                    {starProject.description}
                  </p>

                  {/* Mini Terminal Pipeline Visualization */}
                  <div
                    className="rounded-2xl p-3.5 border font-mono text-[11px] space-y-2.5"
                    style={{
                      background: 'var(--code-bg)',
                      borderColor: 'var(--card-border)',
                    }}
                  >
                    <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--muted)' }}>
                      <span className="inline-flex items-center gap-1.5">
                        <Terminal className="w-3 h-3" />
                        {starProject.pipelineStatus}
                      </span>
                    </div>
                    {starProject.pipelineSteps.length > 0 ? (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {starProject.pipelineSteps.map((step, i) => (
                          <span key={`${step.name}-${i}`} className="inline-flex items-center gap-1.5">
                            <span
                              className="px-2 py-0.5 rounded-md font-medium border"
                              style={{
                                background: step.active ? 'var(--accent-soft)' : 'var(--surface)',
                                borderColor: step.active ? 'var(--accent)' : 'var(--card-border)',
                                color: step.active ? 'var(--accent)' : 'var(--fg-2)',
                              }}
                            >
                              {step.name}
                            </span>
                            {i < starProject.pipelineSteps.length - 1 ? (
                              <span style={{ color: 'var(--meta)' }}>→</span>
                            ) : null}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {starProject.pipelineSubtext ? (
                      <div className="text-[10.5px] truncate" style={{ color: 'var(--success)' }}>
                        {starProject.pipelineSubtext}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {starProject.tags.map((t, i) => (
                      <span
                        key={`${t}-${i}`}
                        className="text-[11px] px-2.5 py-0.5 rounded-full"
                        style={{ background: 'var(--card-bg-subtle)', color: 'var(--muted)' }}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <span
                    className="inline-flex items-center gap-1 text-xs font-medium shrink-0"
                    style={{ color: 'var(--accent)' }}
                  >
                    架构解析 <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </article>
            ) : null}

            {/* Card C: Digital Gear & Lab */}
            {modules.gear ? (
              <article
                id="lab"
                className={`bento-card p-6 sm:p-7 flex flex-col justify-between gap-4 ${
                  modules.memo && modules.pulse
                    ? 'md:col-span-4'
                    : modules.memo || modules.pulse
                      ? 'md:col-span-6'
                      : 'md:col-span-12'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold">{gear.title}</h3>
                    <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                  </div>
                  {gear.subtitle ? (
                    <p className="text-xs mt-1" style={{ color: 'var(--muted)' }}>
                      {gear.subtitle}
                    </p>
                  ) : null}

                  <ul className="mt-4 space-y-2.5">
                    {gear.items.map((item, i) => (
                      <li
                        key={`${item.name}-${i}`}
                        className="flex items-center justify-between gap-2 text-sm py-1.5 border-b last:border-b-0"
                        style={{ borderColor: 'var(--border-soft)' }}
                      >
                        {item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline truncate font-medium"
                            style={{ color: 'var(--fg)' }}
                          >
                            {item.name}
                          </a>
                        ) : (
                          <span className="truncate font-medium" style={{ color: 'var(--fg)' }}>
                            {item.name}
                          </span>
                        )}
                        <span
                          className="text-[11px] font-mono px-2 py-0.5 rounded-md shrink-0"
                          style={{ background: 'var(--card-bg-subtle)', color: 'var(--muted)' }}
                        >
                          {item.tag}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {gear.footerNote ? (
                  <div className="text-xs pt-2" style={{ color: 'var(--muted)' }}>
                    {gear.footerNote}
                  </div>
                ) : null}
              </article>
            ) : null}

            {/* Card D: Micro Note / Memo */}
            {modules.memo ? (
              <article
                className={`bento-card p-6 sm:p-7 flex flex-col justify-between gap-5 ${
                  modules.gear && modules.pulse
                    ? 'md:col-span-4'
                    : modules.gear || modules.pulse
                      ? 'md:col-span-6'
                      : 'md:col-span-12'
                }`}
              >
                <div>
                  <span
                    className="text-[11px] font-semibold uppercase tracking-widest"
                    style={{ color: 'var(--muted)' }}
                  >
                    MICRO MEMO
                  </span>
                  <p
                    className="mt-3 text-[15px] leading-relaxed font-medium"
                    style={{ color: 'var(--fg)' }}
                  >
                    “{memo.content}”
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-soft)' }}>
                  <span className="text-xs" style={{ color: 'var(--muted)' }}>
                    {memo.meta}
                  </span>
                  <button
                    type="button"
                    onClick={handleLikeMemo}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-all active:scale-95 cursor-pointer"
                    style={{
                      background: memoLiked ? 'var(--danger-soft)' : 'var(--card-bg-subtle)',
                      borderColor: memoLiked ? 'var(--danger)' : 'var(--card-border)',
                      color: memoLiked ? 'var(--danger)' : 'var(--fg-2)',
                    }}
                  >
                    <Heart className={`w-3.5 h-3.5 ${memoLiked ? 'fill-current' : ''}`} />
                    <span>{memoLikes}</span>
                  </button>
                </div>
              </article>
            ) : null}

            {/* Card E: Open Source Pulse */}
            {modules.pulse ? (
              <article
                className={`bento-card p-6 sm:p-7 flex flex-col justify-between gap-4 ${
                  modules.gear && modules.memo
                    ? 'md:col-span-4'
                    : modules.gear || modules.memo
                      ? 'md:col-span-6'
                      : 'md:col-span-12'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold truncate">{pulse.title}</h3>
                  <span
                    className="text-[11px] font-mono px-2 py-0.5 rounded-full shrink-0"
                    style={{ background: 'var(--card-bg-subtle)', color: 'var(--muted)' }}
                  >
                    {pulse.yearTag}
                  </span>
                </div>

                {/* 24x7 Activity Heatmap */}
                <div
                  className="grid gap-[3px] py-1"
                  style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}
                  aria-label="代码活跃热力图"
                >
                  {(displayHeatmap || []).slice(0, 168).map((level, i) => (
                    <span
                      key={i}
                      className="aspect-square rounded-[3px] block"
                      style={{ background: `var(--heat-${Math.min(4, Math.max(0, level))})` }}
                    />
                  ))}
                </div>

                <div
                  className={`grid gap-3 pt-2 border-t ${
                    displayMetrics.length === 1
                      ? 'grid-cols-1'
                      : displayMetrics.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3'
                  }`}
                  style={{ borderColor: 'var(--border-soft)' }}
                >
                  {displayMetrics.slice(0, 3).map((metric, idx) => (
                    <div key={`${metric.label}-${idx}`}>
                      <div className="text-lg font-bold font-mono tracking-tight" style={{ color: 'var(--fg)' }}>
                        {metric.value}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--muted)' }}>
                        {metric.label}
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            ) : null}
          </section>
        ) : null}

        {/* ─── Writing Section (Search + Category Filter + Articles List) ─── */}
        <section id="writing" className="mt-14 sm:mt-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <span
                className="text-[11px] font-semibold uppercase tracking-widest"
                style={{ color: 'var(--accent)' }}
              >
                WRITING & NOTES
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold mt-1">精选文章</h2>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-80">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--muted)' }}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(siteConfig.postsPerPage || 10);
                }}
                placeholder="搜索文章、标签或关键词..."
                className="apple-input w-full pl-10 pr-16 py-2.5 text-sm"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--muted)' }}
                  aria-label="清空搜索"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono px-1.5 py-0.5 rounded border"
                  style={{
                    background: 'var(--surface)',
                    borderColor: 'var(--border-soft)',
                    color: 'var(--muted)',
                  }}
                >
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center justify-between gap-3 flex-wrap mb-6">
            <div className="flex items-center gap-2 flex-wrap">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setVisibleCount(siteConfig.postsPerPage || 10);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer"
                    style={{
                      background: active ? 'var(--fg)' : 'var(--card-bg)',
                      color: active ? 'var(--bg)' : 'var(--fg-2)',
                      borderColor: active ? 'var(--fg)' : 'var(--card-border)',
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-mono" style={{ color: 'var(--muted)' }}>
              共 {filteredArticles.length} 篇
            </span>
          </div>

          {/* Articles List */}
          {displayedArticles.length === 0 ? (
            <div className="bento-card p-12 text-center space-y-3">
              <p className="text-sm" style={{ color: 'var(--muted)' }}>
                没有找到与 “{searchQuery || selectedCategory}” 匹配的文章
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('全部');
                }}
                className="apple-btn-secondary px-4 py-2 text-xs cursor-pointer"
              >
                清除筛选条件
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {displayedArticles.map((art) => (
                <Link
                  key={art.id}
                  href={`/article/${art.slug}`}
                  className="bento-card bento-card-interactive p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 group block"
                >
                  <div className="sm:w-28 shrink-0 flex sm:flex-col gap-3 sm:gap-0.5 text-xs font-mono" style={{ color: 'var(--muted)' }}>
                    <span>{(art.createdAt || '').slice(0, 10)}</span>
                    <span className="opacity-75">{art.readingTime}</span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-semibold group-hover:text-[var(--accent)] transition-colors line-clamp-1">
                      {art.title}
                    </h3>
                    <p className="mt-1 text-sm line-clamp-2" style={{ color: 'var(--muted)' }}>
                      {art.summary}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span
                      className="text-xs px-3 py-1 rounded-full font-medium"
                      style={{ background: 'var(--card-bg-subtle)', color: 'var(--fg-2)' }}
                    >
                      {art.category}
                    </span>
                    <ArrowRight
                      className="w-4 h-4 transition-transform group-hover:translate-x-1"
                      style={{ color: 'var(--muted)' }}
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}

          {filteredArticles.length > visibleCount ? (
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + (siteConfig.postsPerPage || 10))}
                className="apple-btn-secondary px-6 py-2.5 text-sm cursor-pointer"
              >
                加载更多文章 ({filteredArticles.length - visibleCount} 篇待展示)
              </button>
            </div>
          ) : null}
        </section>
      </main>

      <Footer siteConfig={siteConfig} />
      <ScrollToTop />

      {/* ─── Star Project Architecture Drawer/Modal ─── */}
      {projectModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 backdrop-blur-md"
          style={{ background: 'var(--modal-overlay)' }}
          onClick={() => setProjectModalOpen(false)}
        >
          <div
            className="bento-card max-w-xl w-full p-6 sm:p-8 max-h-[85vh] overflow-y-auto space-y-5"
            style={{ background: 'var(--surface)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span
                  className="text-[11px] font-semibold uppercase tracking-widest"
                  style={{ color: 'var(--accent)' }}
                >
                  {starProject.eyebrow}
                </span>
                <h2 className="text-2xl font-bold mt-1">{starProject.title}</h2>
                {starProject.drawerDetail.subtitle ? (
                  <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
                    {starProject.drawerDetail.subtitle}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center border cursor-pointer"
                style={{ borderColor: 'var(--card-border)', color: 'var(--muted)' }}
                aria-label="关闭弹窗"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {starProject.drawerDetail.painPoint ? (
              <div
                className="p-4 rounded-2xl text-sm leading-relaxed border"
                style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)', color: 'var(--fg-2)' }}
              >
                {starProject.drawerDetail.painPoint}
              </div>
            ) : null}

            {starProject.drawerDetail.features.length > 0 ? (
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  核心工程特性
                </h4>
                <ul className="space-y-2">
                  {starProject.drawerDetail.features.map((feat, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm" style={{ color: 'var(--fg-2)' }}>
                      <span
                        className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
                        style={{ background: 'var(--accent)' }}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-soft)' }}>
              {starProject.drawerDetail.demoUrl ? (
                <a
                  href={starProject.drawerDetail.demoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="apple-btn-secondary px-4 py-2 text-sm inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-4 h-4" /> 在线演示
                </a>
              ) : null}
              {starProject.drawerDetail.repoUrl ? (
                <a
                  href={starProject.drawerDetail.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="apple-btn-primary px-5 py-2 text-sm inline-flex items-center gap-1.5"
                >
                  <Github className="w-4 h-4" /> 查看源码
                </a>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
