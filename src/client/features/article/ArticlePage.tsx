import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  Heart,
  List,
  MessageSquare,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ArticlePageData, PublicCommentItem } from '../../../shared/types';
import { Footer } from '../../components/Footer';
import { MarkdownContent } from '../../components/MarkdownContent';
import { Navbar } from '../../components/Navbar';
import { ScrollToTop } from '../../components/ScrollToTop';
import { apiFetch, consumeInitialData } from '../../lib/api';
import type { TocHeading } from '../../lib/markdown';
import { Link } from '../../lib/router';
import { useToast } from '../../lib/toast';

export function ArticlePage({ slug }: { slug: string }) {
  const { showToast } = useToast();
  const [data, setData] = useState<ArticlePageData | null>(() => {
    const init = consumeInitialData();
    if (init?.page === 'article' && init.article && init.article.article.slug === slug) {
      return init.article;
    }
    return null;
  });
  const [loading, setLoading] = useState(!data);
  const [notFound, setNotFound] = useState(false);

  const [views, setViews] = useState(data?.stats.views ?? 0);
  const [likes, setLikes] = useState(data?.stats.likes ?? 0);
  const [liked, setLiked] = useState(false);
  const [comments, setComments] = useState<PublicCommentItem[]>(data?.comments ?? []);

  // Reading progress & TOC
  const [readProgress, setReadProgress] = useState(0);
  const [showStickyTitle, setShowStickyTitle] = useState(false);
  const [headings, setHeadings] = useState<TocHeading[]>([]);
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);

  // Comment form
  const [replyTo, setReplyTo] = useState<PublicCommentItem | null>(null);
  const [author, setAuthor] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [commentText, setCommentText] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  useEffect(() => {
    if (data && data.article.slug === slug) {
      setViews(data.stats.views);
      setLikes(data.stats.likes);
      setComments(data.comments);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setNotFound(false);

    apiFetch<{ success: boolean; data: ArticlePageData }>(
      `/api/public/articles/${encodeURIComponent(slug)}`
    )
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setViews(res.data.stats.views);
        setLikes(res.data.stats.likes);
        setComments(res.data.comments);
        document.title = `${res.data.article.title} · ${res.data.siteConfig.browserTitle?.trim() || res.data.siteConfig.siteName}`;
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, data]);

  // Record view once on mount & load liked state
  useEffect(() => {
    if (!data?.article.id) return;
    const artId = data.article.id;
    try {
      setLiked(localStorage.getItem(`leafblog-liked-${artId}`) === '1');
    } catch {
      // ignore
    }

    if (data.article.status === 'published') {
      apiFetch<{ success: boolean; stats: { views: number; likes: number } }>(
        `/api/public/articles/${encodeURIComponent(artId)}/view`,
        { method: 'POST' }
      )
        .then((res) => {
          if (res.stats) setViews(res.stats.views);
        })
        .catch(() => {});
    }
  }, [data?.article.id, data?.article.status]);

  // Reading progress bar & sticky title & Scroll Spy
  useEffect(() => {
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setReadProgress(docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0);
      setShowStickyTitle(scrollTop > 220);

      if (headings.length > 0) {
        let current = headings[0].id;
        for (const h of headings) {
          const el = document.getElementById(h.id);
          if (el && el.getBoundingClientRect().top <= 130) {
            current = h.id;
          }
        }
        setActiveHeadingId(current);
      }
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [headings]);

  const handleHeadingsChange = useCallback((list: TocHeading[]) => {
    setHeadings(list);
    if (list.length > 0) setActiveHeadingId(list[0].id);
  }, []);

  const handleLikeArticle = async () => {
    if (!data) return;
    if (liked) {
      showToast('感谢支持，你已经赞过本文啦', 'info');
      return;
    }
    setLiked(true);
    setLikes((n) => n + 1);
    try {
      const res = await apiFetch<{ success: boolean; stats: { likes: number } }>(
        `/api/public/articles/${encodeURIComponent(data.article.id)}/like`,
        { method: 'POST' }
      );
      setLikes(res.stats.likes);
      try {
        localStorage.setItem(`leafblog-liked-${data.article.id}`, '1');
      } catch {
        // ignore
      }
    } catch (err) {
      setLiked(false);
      setLikes((n) => Math.max(0, n - 1));
      showToast(err instanceof Error ? err.message : '点赞失败', 'error');
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    if (!author.trim() || !commentText.trim()) {
      showToast('请填写昵称与评论内容', 'error');
      return;
    }
    setSubmittingComment(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        status: 'pending' | 'approved';
        comment?: PublicCommentItem;
        message: string;
      }>(`/api/public/articles/${encodeURIComponent(data.article.id)}/comments`, {
        method: 'POST',
        body: JSON.stringify({
          author,
          email,
          website,
          content: commentText,
          parentId: replyTo?.id,
          hp: honeypot,
        }),
      });
      showToast(res.message, 'success');
      if (res.status === 'approved' && res.comment) {
        setComments((prev) => [...prev, res.comment!]);
      }
      setCommentText('');
      setReplyTo(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '评论提交失败', 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const groupedComments = useMemo(() => {
    const roots = comments.filter((c) => !c.parentId);
    const repliesByParent = new Map<string, PublicCommentItem[]>();
    for (const c of comments) {
      if (c.parentId) {
        const list = repliesByParent.get(c.parentId) || [];
        list.push(c);
        repliesByParent.set(c.parentId, list);
      }
    }
    return { roots, repliesByParent };
  }, [comments]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-sm animate-pulse" style={{ color: 'var(--muted)' }}>
          正在加载文章...
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-4xl font-bold">404</h1>
        <p className="text-sm" style={{ color: 'var(--muted)' }}>
          这篇文章可能已移动或尚未发布。
        </p>
        <Link href="/" className="apple-btn-primary px-5 py-2 text-sm">
          返回博客首页
        </Link>
      </div>
    );
  }

  const { siteConfig, article, newer, older } = data;
  const allowComments = siteConfig.commentsEnabled && article.commentsEnabled;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top 2.5px Reading Progress Bar */}
      <div
        className="fixed top-0 left-0 z-[60] h-[2.5px] transition-[width] duration-100"
        style={{ width: `${readProgress}%`, background: 'var(--accent)' }}
      />

      <Navbar
        siteConfig={siteConfig}
        articleMode={{ title: article.title, showStickyTitle }}
      />

      <main className="flex-1 w-full max-w-[1120px] mx-auto px-5 sm:px-6 pt-8 sm:pt-12">
        <div className="flex flex-col lg:flex-row gap-10 items-start">
          {/* Main Reading Canvas */}
          <article className="w-full lg:max-w-[780px] flex-1 min-w-0">
            {/* Article Header */}
            <header className="space-y-5 mb-8">
              <div className="flex items-center gap-2.5 flex-wrap text-xs" style={{ color: 'var(--muted)' }}>
                <span
                  className="px-3 py-1 rounded-full font-medium"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {article.category}
                </span>
                {article.status === 'draft' ? (
                  <span
                    className="px-2.5 py-1 rounded-full font-medium"
                    style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
                  >
                    草稿预览
                  </span>
                ) : null}
                <span className="font-mono">{article.createdAt.slice(0, 10)}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> {article.readingTime}
                </span>
                <span>{article.wordCount} 字</span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" /> {views}
                </span>
              </div>

              <h1 className="text-3xl sm:text-[40px] font-bold leading-[1.18] tracking-tight">
                {article.title}
              </h1>

              {article.summary ? (
                <p
                  className="text-base leading-relaxed pl-4 border-l-2 italic"
                  style={{ borderColor: 'var(--accent)', color: 'var(--muted)' }}
                >
                  {article.summary}
                </p>
              ) : null}

              {article.tags.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {article.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-xs px-2.5 py-0.5 rounded-full border"
                      style={{
                        background: 'var(--card-bg-subtle)',
                        borderColor: 'var(--card-border)',
                        color: 'var(--muted)',
                      }}
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}

              {article.coverImg ? (
                <div className="pt-2">
                  <img
                    src={article.coverImg}
                    alt={article.title}
                    className="w-full aspect-video object-cover rounded-3xl border shadow-sm"
                    style={{ borderColor: 'var(--card-border)' }}
                  />
                </div>
              ) : null}
            </header>

            {/* Body Surface */}
            <div className="bento-card p-6 sm:p-10">
              <MarkdownContent
                markdown={article.contentMd}
                onHeadingsChange={handleHeadingsChange}
              />
            </div>

            {/* Copyright + Like Action */}
            <div className="mt-8 bento-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 text-xs" style={{ color: 'var(--muted)' }}>
                <div className="font-semibold text-sm" style={{ color: 'var(--fg)' }}>
                  版权与许可声明
                </div>
                <p>{siteConfig.copyrightNotice}</p>
              </div>
              <button
                type="button"
                onClick={handleLikeArticle}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border shrink-0 transition-all active:scale-95 cursor-pointer"
                style={{
                  background: liked ? 'var(--danger-soft)' : 'var(--card-bg-subtle)',
                  borderColor: liked ? 'var(--danger)' : 'var(--card-border)',
                  color: liked ? 'var(--danger)' : 'var(--fg)',
                }}
              >
                <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
                <span>{liked ? '已赞' : '赞赏鼓励'} · {likes}</span>
              </button>
            </div>

            {/* Prev / Next Navigation */}
            {newer || older ? (
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {newer ? (
                  <Link
                    href={`/article/${newer.slug}`}
                    className="bento-card bento-card-interactive p-5 block"
                  >
                    <div className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--muted)' }}>
                      <ArrowLeft className="w-3.5 h-3.5" /> 较新一篇
                    </div>
                    <div className="mt-1.5 font-semibold text-sm line-clamp-1">{newer.title}</div>
                  </Link>
                ) : (
                  <div />
                )}
                {older ? (
                  <Link
                    href={`/article/${older.slug}`}
                    className="bento-card bento-card-interactive p-5 block sm:text-right"
                  >
                    <div className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--muted)' }}>
                      较早一篇 <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                    <div className="mt-1.5 font-semibold text-sm line-clamp-1">{older.title}</div>
                  </Link>
                ) : null}
              </div>
            ) : null}

            {/* Native KV Comments Section */}
            {allowComments ? (
              <section className="mt-10 bento-card p-6 sm:p-8 space-y-6" id="comments">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-bold inline-flex items-center gap-2">
                    <MessageSquare className="w-5 h-5" style={{ color: 'var(--accent)' }} />
                    <span>评论交流 ({comments.length})</span>
                  </h3>
                  <span className="text-xs" style={{ color: 'var(--muted)' }}>
                    {siteConfig.commentModeration === 'manual' ? '开启审核后展示' : '即时发布'}
                  </span>
                </div>

                {/* Submit Form */}
                <form onSubmit={handleSubmitComment} className="space-y-3.5">
                  {replyTo ? (
                    <div
                      className="flex items-center justify-between px-3.5 py-2 rounded-xl text-xs"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <span>正在回复 @{replyTo.author}</span>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        className="cursor-pointer hover:opacity-75"
                      >
                        取消回复
                      </button>
                    </div>
                  ) : null}

                  {/* Honeypot field hidden from human users */}
                  <input
                    type="text"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    className="hidden"
                    aria-hidden="true"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="你的昵称 *"
                      className="apple-input px-3.5 py-2.5 text-sm"
                    />
                    <input
                      type="email"
                      maxLength={120}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="邮箱（选填，不公开）"
                      className="apple-input px-3.5 py-2.5 text-sm"
                    />
                    <input
                      type="text"
                      maxLength={200}
                      value={website}
                      onChange={(e) => setWebsite(e.target.value)}
                      placeholder="个人网站（选填）"
                      className="apple-input px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <textarea
                    required
                    rows={3}
                    maxLength={1000}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="写下你的思考、提问或建议..."
                    className="apple-input w-full px-3.5 py-3 text-sm resize-y"
                  />

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={submittingComment}
                      className="apple-btn-primary px-5 py-2 text-sm inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submittingComment ? '提交中...' : '发表评论'}</span>
                    </button>
                  </div>
                </form>

                {/* Comments List */}
                <div className="space-y-4 pt-2 border-t" style={{ borderColor: 'var(--border-soft)' }}>
                  {groupedComments.roots.length === 0 ? (
                    <p className="text-sm text-center py-6" style={{ color: 'var(--muted)' }}>
                      还没有评论，欢迎留下你的第一条想法。
                    </p>
                  ) : (
                    groupedComments.roots.map((cmt) => {
                      const children = groupedComments.repliesByParent.get(cmt.id) || [];
                      return (
                        <div
                          key={cmt.id}
                          className="p-4 rounded-2xl border space-y-3"
                          style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-sm">
                                {cmt.website ? (
                                  <a
                                    href={cmt.website}
                                    target="_blank"
                                    rel="noopener noreferrer nofollow"
                                    className="hover:underline"
                                  >
                                    {cmt.author}
                                  </a>
                                ) : (
                                  cmt.author
                                )}
                              </span>
                              {cmt.isAdmin ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full"
                                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                                >
                                  <ShieldCheck className="w-3 h-3" /> 作者
                                </span>
                              ) : null}
                              <span className="text-xs font-mono" style={{ color: 'var(--muted)' }}>
                                {cmt.createdAt.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setReplyTo(cmt)}
                              className="text-xs hover:underline cursor-pointer"
                              style={{ color: 'var(--accent)' }}
                            >
                              回复
                            </button>
                          </div>

                          <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--fg-2)' }}>
                            {cmt.content}
                          </p>

                          {children.length > 0 ? (
                            <div className="pl-4 border-l-2 space-y-2.5" style={{ borderColor: 'var(--border-soft)' }}>
                              {children.map((rep) => (
                                <div key={rep.id} className="space-y-1">
                                  <div className="flex items-center gap-2 text-xs">
                                    <span className="font-semibold" style={{ color: 'var(--fg)' }}>
                                      {rep.author}
                                    </span>
                                    {rep.isAdmin ? (
                                      <span
                                        className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full"
                                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                                      >
                                        <ShieldCheck className="w-2.5 h-2.5" /> 作者
                                      </span>
                                    ) : null}
                                    <span className="font-mono" style={{ color: 'var(--muted)' }}>
                                      {rep.createdAt.slice(0, 16).replace('T', ' ')}
                                    </span>
                                  </div>
                                  <p className="text-sm whitespace-pre-wrap" style={{ color: 'var(--fg-2)' }}>
                                    {rep.content}
                                  </p>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            ) : null}
          </article>

          {/* Desktop Sticky TOC Panel */}
          {headings.length > 0 ? (
            <aside className="hidden lg:block w-64 shrink-0 sticky top-24">
              <div className="bento-card p-5 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                  目录导航
                </div>
                <nav className="space-y-1 max-h-[65vh] overflow-y-auto pr-1">
                  {headings.map((h) => {
                    const active = activeHeadingId === h.id;
                    return (
                      <a
                        key={h.id}
                        href={`#${h.id}`}
                        onClick={(e) => {
                          e.preventDefault();
                          document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="block py-1 text-[13px] leading-snug border-l-2 transition-all truncate"
                        style={{
                          paddingLeft: h.level === 3 ? '20px' : '12px',
                          borderColor: active ? 'var(--accent)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--muted)',
                          fontWeight: active ? 600 : 400,
                        }}
                      >
                        {h.text}
                      </a>
                    );
                  })}
                </nav>
              </div>
            </aside>
          ) : null}
        </div>
      </main>

      {/* Mobile Floating TOC Trigger & Drawer */}
      {headings.length > 0 ? (
        <>
          <button
            type="button"
            onClick={() => setMobileTocOpen(true)}
            className="lg:hidden fixed bottom-20 right-6 z-40 w-11 h-11 rounded-full flex items-center justify-center shadow-lg border backdrop-blur-xl cursor-pointer"
            style={{
              background: 'var(--card-bg)',
              borderColor: 'var(--card-border-hover)',
              color: 'var(--fg)',
            }}
            aria-label="打开文章目录"
          >
            <List className="w-4 h-4" />
          </button>

          {mobileTocOpen ? (
            <div
              className="lg:hidden fixed inset-0 z-50 flex items-end justify-center backdrop-blur-sm"
              style={{ background: 'var(--modal-overlay)' }}
              onClick={() => setMobileTocOpen(false)}
            >
              <div
                className="w-full max-h-[70vh] rounded-t-3xl p-6 overflow-y-auto space-y-3"
                style={{ background: 'var(--surface)' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">文章目录</span>
                  <button
                    type="button"
                    onClick={() => setMobileTocOpen(false)}
                    className="p-1.5 rounded-full"
                    style={{ color: 'var(--muted)' }}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {headings.map((h) => (
                    <a
                      key={h.id}
                      href={`#${h.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        setMobileTocOpen(false);
                        document.getElementById(h.id)?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="block py-2 text-sm border-b"
                      style={{
                        paddingLeft: h.level === 3 ? '16px' : '0px',
                        borderColor: 'var(--border-soft)',
                        color: activeHeadingId === h.id ? 'var(--accent)' : 'var(--fg-2)',
                      }}
                    >
                      {h.text}
                    </a>
                  ))}
                </nav>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      <Footer siteConfig={siteConfig} />
      <ScrollToTop />
    </div>
  );
}
