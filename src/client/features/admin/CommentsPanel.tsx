import { useEffect, useState } from 'react';
import { Check, MessageSquareReply, ShieldCheck, Trash2 } from 'lucide-react';
import type { AdminCommentRecord } from '../../../shared/types';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast';

export function CommentsPanel({ onChanged }: { onChanged: () => void }) {
  const { showToast } = useToast();
  const [filter, setFilter] = useState<'pending' | 'approved' | 'all'>('all');
  const [records, setRecords] = useState<AdminCommentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyingKey, setReplyingKey] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const load = async (st = filter) => {
    setLoading(true);
    try {
      const res = await apiFetch<{ success: boolean; comments: AdminCommentRecord[] }>(
        `/api/admin/comments?status=${st}`
      );
      setRecords(res.comments || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '加载评论失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(filter);
  }, [filter]);

  const handleModerate = async (rec: AdminCommentRecord, nextStatus: 'approved' | 'pending') => {
    try {
      await apiFetch(
        `/api/admin/comments/${encodeURIComponent(rec.articleId)}/${encodeURIComponent(rec.comment.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      showToast(nextStatus === 'approved' ? '评论已审核通过并实时展示' : '已移回待审核', 'success');
      load();
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败', 'error');
    }
  };

  const handleDelete = async (rec: AdminCommentRecord) => {
    if (!window.confirm('确定删除这条评论吗？')) return;
    try {
      await apiFetch(
        `/api/admin/comments/${encodeURIComponent(rec.articleId)}/${encodeURIComponent(rec.comment.id)}`,
        { method: 'DELETE' }
      );
      showToast('评论已删除', 'success');
      load();
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败', 'error');
    }
  };

  const handleReply = async (rec: AdminCommentRecord) => {
    if (!replyText.trim()) return;
    try {
      await apiFetch(
        `/api/admin/comments/${encodeURIComponent(rec.articleId)}/${encodeURIComponent(rec.comment.id)}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({ content: replyText }),
        }
      );
      showToast('作者回复已发布', 'success');
      setReplyText('');
      setReplyingKey(null);
      load();
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '回复失败', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">评论审核与互动管理</h2>
        <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
          管理全站原生 KV 评论，支持一键放行、删除垃圾评论以及以「作者认证」身份快捷回复。
        </p>
      </div>

      <div className="flex items-center gap-2">
        {(['pending', 'approved', 'all'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className="px-4 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
            style={{
              background: filter === tab ? 'var(--fg)' : 'var(--card-bg)',
              color: filter === tab ? 'var(--bg)' : 'var(--fg-2)',
              borderColor: filter === tab ? 'var(--fg)' : 'var(--card-border)',
            }}
          >
            {tab === 'pending' ? '待审核' : tab === 'approved' ? '已展示' : '全部评论'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bento-card p-10 text-center text-sm" style={{ color: 'var(--muted)' }}>
          加载中...
        </div>
      ) : records.length === 0 ? (
        <div className="bento-card p-10 text-center text-sm" style={{ color: 'var(--muted)' }}>
          当前筛选下没有评论。
        </div>
      ) : (
        <div className="space-y-3.5">
          {records.map((rec) => {
            const key = `${rec.articleId}:${rec.comment.id}`;
            const isReplying = replyingKey === key;
            return (
              <div key={key} className="bento-card p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span
                      className="px-2 py-0.5 rounded-full font-medium"
                      style={{
                        background:
                          rec.comment.status === 'approved' ? 'var(--success-soft)' : 'var(--warning-soft)',
                        color: rec.comment.status === 'approved' ? 'var(--success)' : 'var(--warning)',
                      }}
                    >
                      {rec.comment.status === 'approved' ? '已通过' : '待审核'}
                    </span>
                    <span className="font-semibold text-sm" style={{ color: 'var(--fg)' }}>
                      {rec.comment.author}
                    </span>
                    {rec.comment.isAdmin ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <ShieldCheck className="w-3 h-3" /> 作者
                      </span>
                    ) : null}
                    {rec.comment.email ? (
                      <span style={{ color: 'var(--muted)' }}>{rec.comment.email}</span>
                    ) : null}
                    <span className="font-mono" style={{ color: 'var(--muted)' }}>
                      {rec.comment.createdAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>

                  <a
                    href={`/article/${rec.articleSlug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs hover:underline truncate max-w-xs"
                    style={{ color: 'var(--accent)' }}
                  >
                    所属文章：《{rec.articleTitle}》
                  </a>
                </div>

                <p
                  className="text-sm whitespace-pre-wrap p-3.5 rounded-xl border"
                  style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)', color: 'var(--fg-2)' }}
                >
                  {rec.comment.content}
                </p>

                <div className="flex items-center justify-end gap-2">
                  {rec.comment.status !== 'approved' ? (
                    <button
                      type="button"
                      onClick={() => handleModerate(rec, 'approved')}
                      className="apple-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> 审核通过
                    </button>
                  ) : null}
                  {!rec.comment.parentId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingKey(isReplying ? null : key);
                        setReplyText('');
                      }}
                      className="apple-btn-secondary px-3.5 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquareReply className="w-3.5 h-3.5" /> 作者回复
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handleDelete(rec)}
                    className="apple-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 删除
                  </button>
                </div>

                {isReplying ? (
                  <div className="pt-2 flex gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="输入作者回复内容（将自动审核并通过原评论）..."
                      className="apple-input flex-1 px-3 py-2 text-xs"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleReply(rec);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleReply(rec)}
                      className="apple-btn-primary px-4 py-2 text-xs cursor-pointer"
                    >
                      发送回复
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
