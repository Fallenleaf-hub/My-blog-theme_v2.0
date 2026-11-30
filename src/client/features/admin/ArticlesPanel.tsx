import { useMemo, useState } from 'react';
import { Edit3, ExternalLink, Eye, Heart, Plus, Search, Trash2 } from 'lucide-react';
import type { ArticleSummary } from '../../../shared/types';
import { apiFetch } from '../../lib/api';
import { Link } from '../../lib/router';
import { useToast } from '../../lib/toast';

export type EnrichedArticle = ArticleSummary & { views?: number; likes?: number };

interface ArticlesPanelProps {
  articles: EnrichedArticle[];
  onRefresh: () => void;
}

export function ArticlesPanel({ articles, onRefresh }: ArticlesPanelProps) {
  const { showToast } = useToast();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.slug.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [articles, query, statusFilter]);

  const handleDelete = async (art: EnrichedArticle) => {
    if (!window.confirm(`确定永久删除文章《${art.title}》及其评论吗？此操作不可撤销。`)) {
      return;
    }
    setDeletingId(art.id);
    try {
      await apiFetch(`/api/admin/articles/${encodeURIComponent(art.id)}`, { method: 'DELETE' });
      showToast('文章已删除并刷新边缘缓存', 'success');
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">文章撰写与管理</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            纯网页沉浸式 Markdown 写作，支持 KaTeX 数学公式、Mermaid 图表与粘贴上传 WebP 配图。
          </p>
        </div>
        <Link
          href="/admin/edit"
          className="apple-btn-primary px-5 py-2.5 text-sm inline-flex items-center gap-1.5 self-start"
        >
          <Plus className="w-4 h-4" /> 新建文章
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(['all', 'published', 'draft'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className="px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
              style={{
                background: statusFilter === st ? 'var(--fg)' : 'var(--card-bg)',
                color: statusFilter === st ? 'var(--bg)' : 'var(--fg-2)',
                borderColor: statusFilter === st ? 'var(--fg)' : 'var(--card-border)',
              }}
            >
              {st === 'all' ? `全部 (${articles.length})` : st === 'published' ? '已发布' : '草稿箱'}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="过滤标题、Slug 或分类..."
            className="apple-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bento-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-sm" style={{ color: 'var(--muted)' }}>
            暂无符合条件的文章，点击右上角「新建文章」开始创作。
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border-soft)' }}>
            {filtered.map((art) => (
              <div
                key={art.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--card-bg-subtle)] transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                      style={{
                        background: art.status === 'published' ? 'var(--success-soft)' : 'var(--warning-soft)',
                        color: art.status === 'published' ? 'var(--success)' : 'var(--warning)',
                      }}
                    >
                      {art.status === 'published' ? '已发布' : '草稿'}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--card-bg-subtle)', color: 'var(--muted)' }}>
                      {art.category}
                    </span>
                    <Link
                      href={`/admin/edit/${art.id}`}
                      className="font-semibold text-sm hover:text-[var(--accent)] truncate"
                    >
                      {art.title}
                    </Link>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono flex-wrap" style={{ color: 'var(--muted)' }}>
                    <span>/{art.slug}</span>
                    <span>{art.createdAt.slice(0, 10)}</span>
                    <span>{art.wordCount} 字</span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3 h-3" /> {art.views ?? 0}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3 h-3" /> {art.likes ?? 0}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/admin/edit/${art.id}`}
                    className="apple-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> 编辑
                  </Link>
                  <a
                    href={`/article/${art.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="apple-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> 查看
                  </a>
                  <button
                    type="button"
                    disabled={deletingId === art.id}
                    onClick={() => handleDelete(art)}
                    className="p-2 rounded-full border cursor-pointer hover:opacity-80"
                    style={{ borderColor: 'var(--card-border)', color: 'var(--danger)' }}
                    title="删除文章"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
