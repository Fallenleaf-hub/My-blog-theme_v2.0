import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Columns2,
  Eye,
  FileCode2,
  ImagePlus,
  Maximize2,
  Minimize2,
  Save,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ArticleDetail, MediaItem, SitemapChangeFreq } from '../../../shared/types';
import { MarkdownContent } from '../../components/MarkdownContent';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import { ApiError, apiFetch } from '../../lib/api';
import { compressImageForKv } from '../../lib/imageCompress';
import { Link, useRouter } from '../../lib/router';
import { useToast } from '../../lib/toast';

type ViewMode = 'split' | 'code' | 'preview';

function countWords(md: string): { words: number; minutes: number } {
  const cjk = (md.match(/[\u4e00-\u9fa5]/g) || []).length;
  const latin = (md.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[a-zA-Z0-9]+/g) || []).length;
  const words = cjk + latin;
  const minutes = Math.max(1, Math.ceil(cjk / 380 + latin / 220));
  return { words, minutes };
}

function generateSlugSuggestion(title: string): string {
  const ascii = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  if (ascii.length >= 3) return ascii;
  return `post-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

export function EditorPage({ articleId }: { articleId?: string }) {
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(Boolean(articleId));
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [currentId, setCurrentId] = useState<string | undefined>(articleId);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [summary, setSummary] = useState('');
  const [contentMd, setContentMd] = useState('# 在此开始写作\n\n支持 **Markdown**、$KaTeX$ 数学公式、```mermaid 流程图，以及直接粘贴截图上传至 KV 媒体库。');
  const [category, setCategory] = useState('技术折腾');
  const [tags, setTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');
  const [coverImg, setCoverImg] = useState('');
  const [priority, setPriority] = useState(0.7);
  const [changefreq, setChangefreq] = useState<SitemapChangeFreq>('weekly');
  const [status, setStatus] = useState<'published' | 'draft'>('published');
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [createdAt, setCreatedAt] = useState('');

  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [zenMode, setZenMode] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [localSavedAt, setLocalSavedAt] = useState<string>('');

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const bodyImgInputRef = useRef<HTMLInputElement>(null);

  const draftStorageKey = `leafblog-draft-${articleId || 'new'}`;

  // Load existing article or verify auth
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (articleId) {
          const res = await apiFetch<{ success: boolean; article: ArticleDetail }>(
            `/api/admin/articles/${encodeURIComponent(articleId)}`
          );
          if (!active) return;
          const a = res.article;
          setCurrentId(a.id);
          setTitle(a.title);
          setSlug(a.slug);
          setSummary(a.summary);
          setContentMd(a.contentMd);
          setCategory(a.category);
          setTags(a.tags || []);
          setCoverImg(a.coverImg || '');
          setPriority(a.priority ?? 0.7);
          setChangefreq(a.changefreq || 'weekly');
          setStatus(a.status);
          setCommentsEnabled(a.commentsEnabled ?? true);
          setCreatedAt(a.createdAt || '');
        } else {
          const auth = await apiFetch<{ authenticated: boolean }>('/api/auth/me');
          if (!auth.authenticated) {
            navigate('/login', { replace: true });
            return;
          }
          // Offer restore of local unsaved draft for new post
          try {
            const raw = localStorage.getItem(draftStorageKey);
            if (raw) {
              const draft = JSON.parse(raw) as { title?: string; contentMd?: string; slug?: string };
              if (draft.title || draft.contentMd) {
                if (window.confirm('检测到本地未发布的草稿缓存，是否恢复？')) {
                  if (draft.title) setTitle(draft.title);
                  if (draft.contentMd) setContentMd(draft.contentMd);
                  if (draft.slug) setSlug(draft.slug);
                }
              }
            }
          } catch {
            // ignore
          }
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          navigate('/login', { replace: true });
          return;
        }
        showToast(err instanceof Error ? err.message : '加载文章失败', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [articleId, draftStorageKey, navigate, showToast]);

  // Auto-save draft to localStorage every 15s when dirty
  useEffect(() => {
    if (!dirty) return;
    const timer = setInterval(() => {
      try {
        localStorage.setItem(
          draftStorageKey,
          JSON.stringify({ title, slug, summary, contentMd, category, tags, updatedAt: Date.now() })
        );
        setLocalSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch {
        // ignore
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [dirty, draftStorageKey, title, slug, summary, contentMd, category, tags]);

  const handleSave = useCallback(
    async (targetStatus?: 'published' | 'draft') => {
      const effectiveStatus = targetStatus ?? status;
      const finalTitle = title.trim();
      if (!finalTitle) {
        showToast('请先输入文章标题', 'error');
        return;
      }
      const finalSlug = (slug.trim() || generateSlugSuggestion(finalTitle)).replace(/\s+/g, '-');
      setSlug(finalSlug);
      setStatus(effectiveStatus);
      setSaving(true);

      try {
        const payload = {
          title: finalTitle,
          slug: finalSlug,
          summary,
          contentMd,
          category: category.trim() || '技术折腾',
          tags,
          coverImg,
          priority,
          changefreq,
          status: effectiveStatus,
          commentsEnabled,
          createdAt: createdAt || undefined,
        };

        if (currentId) {
          const res = await apiFetch<{ success: boolean; article: ArticleDetail; message: string }>(
            `/api/admin/articles/${encodeURIComponent(currentId)}`,
            { method: 'PUT', body: JSON.stringify(payload) }
          );
          setCreatedAt(res.article.createdAt);
          showToast(res.message || '文章已更新并实时生效', 'success');
        } else {
          const res = await apiFetch<{ success: boolean; article: ArticleDetail; message: string }>(
            '/api/admin/articles',
            { method: 'POST', body: JSON.stringify(payload) }
          );
          setCurrentId(res.article.id);
          setCreatedAt(res.article.createdAt);
          window.history.replaceState({}, '', `/admin/edit/${res.article.id}`);
          showToast(res.message || '文章已发布', 'success');
        }

        setDirty(false);
        try {
          localStorage.removeItem(draftStorageKey);
        } catch {
          // ignore
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : '保存失败', 'error');
      } finally {
        setSaving(false);
      }
    },
    [
      status,
      title,
      slug,
      summary,
      contentMd,
      category,
      tags,
      coverImg,
      priority,
      changefreq,
      commentsEnabled,
      createdAt,
      currentId,
      draftStorageKey,
      showToast,
    ]
  );

  // Insert text at cursor in textarea
  const insertAtCursor = useCallback((before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = contentMd.slice(start, end) || placeholder;
    const next = contentMd.slice(0, start) + before + selected + after + contentMd.slice(end);
    setContentMd(next);
    setDirty(true);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  }, [contentMd]);

  // Upload image and insert markdown into editor
  const uploadAndInsertImage = useCallback(
    async (file: File) => {
      setUploadingImg(true);
      try {
        const compressed = await compressImageForKv(file);
        const fd = new FormData();
        fd.append('file', compressed);
        const res = await apiFetch<{ success: boolean; item: MediaItem }>('/api/admin/media', {
          method: 'POST',
          body: fd,
        });
        insertAtCursor(`![${res.item.filename}](${res.item.url})\n`);
        showToast('图片已自动压缩为 WebP 并插入正文', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : '图片上传失败', 'error');
      } finally {
        setUploadingImg(false);
      }
    },
    [insertAtCursor, showToast]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
        return;
      }
      if (e.key === 'Escape') {
        if (inspectorOpen) setInspectorOpen(false);
        else if (zenMode) setZenMode(false);
        return;
      }
      if (document.activeElement === textareaRef.current && (e.metaKey || e.ctrlKey)) {
        const k = e.key.toLowerCase();
        if (k === 'b') {
          e.preventDefault();
          insertAtCursor('**', '**', '加粗文本');
        } else if (k === 'i') {
          e.preventDefault();
          insertAtCursor('*', '*', '斜体文本');
        } else if (k === 'k') {
          e.preventDefault();
          insertAtCursor('[', '](https://)', '链接文字');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave, inspectorOpen, zenMode, insertAtCursor]);

  const stats = useMemo(() => countWords(contentMd), [contentMd]);

  const handleDelete = async () => {
    if (!currentId) return;
    if (!window.confirm('确定永久删除当前文章吗？')) return;
    try {
      await apiFetch(`/api/admin/articles/${encodeURIComponent(currentId)}`, { method: 'DELETE' });
      showToast('文章已删除', 'success');
      navigate('/admin', { replace: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败', 'error');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: 'var(--muted)' }}>
        正在打开编辑器...
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden" style={{ background: 'var(--bg)' }}>
      {/* Top Control Bar */}
      {!zenMode ? (
        <header
          className="h-14 shrink-0 px-4 flex items-center justify-between gap-3 border-b backdrop-blur-2xl"
          style={{ background: 'var(--nav-bg)', borderColor: 'var(--card-border)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-full border shrink-0"
              style={{ borderColor: 'var(--card-border)', color: 'var(--fg-2)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" /> 控制台
            </Link>
            <span className="hidden md:inline-block text-[11px] font-mono shrink-0" style={{ color: 'var(--muted)' }}>
              {dirty ? (localSavedAt ? `🟡 本地暂存 ${localSavedAt}` : '🟡 未保存') : '🟢 已同步'}
            </span>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                textareaRef.current?.focus();
              }
            }}
            placeholder="输入文章标题..."
            className="flex-1 max-w-lg text-center bg-transparent border-none outline-none font-bold text-base sm:text-lg truncate"
            style={{ color: 'var(--fg)' }}
          />

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden xl:inline-block text-xs font-mono mr-1" style={{ color: 'var(--muted)' }}>
              {stats.words} 字 · {stats.minutes} min
            </span>

            {/* View mode segmented pill */}
            <div
              className="hidden sm:flex items-center p-0.5 rounded-full border"
              style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)' }}
            >
              {(
                [
                  ['split', <Columns2 className="w-3.5 h-3.5" key="s" />, '双栏'],
                  ['code', <FileCode2 className="w-3.5 h-3.5" key="c" />, '源码'],
                  ['preview', <Eye className="w-3.5 h-3.5" key="p" />, '预览'],
                ] as const
              ).map(([mode, icon, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  title={label}
                  className="px-2.5 py-1 rounded-full text-xs cursor-pointer transition-colors"
                  style={{
                    background: viewMode === mode ? 'var(--surface)' : 'transparent',
                    color: viewMode === mode ? 'var(--fg)' : 'var(--muted)',
                  }}
                >
                  {icon}
                </button>
              ))}
            </div>

            <input
              ref={bodyImgInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadAndInsertImage(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploadingImg}
              onClick={() => bodyImgInputRef.current?.click()}
              title="上传图片插入光标"
              className="p-2 rounded-full border cursor-pointer"
              style={{ borderColor: 'var(--card-border)', color: 'var(--fg-2)' }}
            >
              <ImagePlus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setZenMode(true)}
              title="禅模式 (Zen Mode)"
              className="hidden sm:flex p-2 rounded-full border cursor-pointer"
              style={{ borderColor: 'var(--card-border)', color: 'var(--fg-2)' }}
            >
              <Maximize2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              title="文章属性 Inspector"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
              style={{
                background: inspectorOpen ? 'var(--accent-soft)' : 'var(--card-bg-subtle)',
                borderColor: inspectorOpen ? 'var(--accent)' : 'var(--card-border)',
                color: inspectorOpen ? 'var(--accent)' : 'var(--fg)',
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden md:inline">属性</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('draft')}
              className="hidden sm:inline-flex apple-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
            >
              存草稿
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('published')}
              className="apple-btn-primary px-4 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? '保存中...' : '发布'}</span>
            </button>

            <div className="hidden md:block">
              <ThemeSwitch />
            </div>
          </div>
        </header>
      ) : (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="fixed top-4 right-4 z-50 px-3 py-1.5 rounded-full text-xs border backdrop-blur-xl inline-flex items-center gap-1 cursor-pointer"
          style={{ background: 'var(--surface)', borderColor: 'var(--card-border)', color: 'var(--muted)' }}
        >
          <Minimize2 className="w-3.5 h-3.5" /> 退出禅模式 (ESC)
        </button>
      )}

      {/* Split Editor Canvas */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {viewMode !== 'preview' ? (
          <div
            className={`flex-1 flex flex-col min-w-0 h-full ${
              viewMode === 'split' ? 'border-r' : 'max-w-4xl mx-auto'
            }`}
            style={{ borderColor: 'var(--card-border)' }}
          >
            <textarea
              ref={textareaRef}
              value={contentMd}
              onChange={(e) => {
                setContentMd(e.target.value);
                setDirty(true);
              }}
              onPaste={(e) => {
                const imgFile = Array.from(e.clipboardData.files || []).find((f) =>
                  f.type.startsWith('image/')
                );
                if (imgFile) {
                  e.preventDefault();
                  uploadAndInsertImage(imgFile);
                }
              }}
              onDrop={(e) => {
                const imgFile = Array.from(e.dataTransfer.files || []).find((f) =>
                  f.type.startsWith('image/')
                );
                if (imgFile) {
                  e.preventDefault();
                  uploadAndInsertImage(imgFile);
                }
              }}
              placeholder="在此撰写 Markdown 正文...（支持直接粘贴截图或拖入图片上传至 KV）"
              className="flex-1 w-full p-6 sm:p-8 bg-transparent border-none outline-none resize-none leading-relaxed text-[14.5px]"
              style={{ fontFamily: 'var(--font-mono)', color: 'var(--fg)' }}
              spellCheck={false}
            />
          </div>
        ) : null}

        {viewMode !== 'code' ? (
          <div
            className={`flex-1 h-full overflow-y-auto p-6 sm:p-10 ${
              viewMode === 'preview' ? 'max-w-4xl mx-auto' : ''
            }`}
            style={{ background: 'var(--surface-warm)' }}
          >
            <div className="max-w-[740px] mx-auto">
              {title ? <h1 className="text-3xl font-bold mb-6">{title}</h1> : null}
              <MarkdownContent markdown={contentMd} />
            </div>
          </div>
        ) : null}
      </div>

      {/* macOS Right Inspector Drawer */}
      {inspectorOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end backdrop-blur-xs"
          style={{ background: 'var(--modal-overlay)' }}
          onClick={() => setInspectorOpen(false)}
        >
          <aside
            className="w-full max-w-sm h-full overflow-y-auto p-6 border-l space-y-5 shadow-2xl"
            style={{ background: 'var(--surface)', borderColor: 'var(--card-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-soft)' }}>
              <span className="font-bold text-sm">文章元数据与发布设置</span>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                className="p-1 rounded-full cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>自定义链接 Slug</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setDirty(true);
                }}
                placeholder="例如：my-first-indie-product"
                className="apple-input w-full px-3 py-2 text-xs font-mono"
              />
              <div className="text-[11px] font-mono truncate" style={{ color: 'var(--muted)' }}>
                预览地址：/article/{slug || '...'}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>封面图 URL 或直传 KV</label>
              {coverImg ? (
                <img
                  src={coverImg}
                  alt="cover"
                  className="w-full aspect-video object-cover rounded-xl border"
                  style={{ borderColor: 'var(--card-border)' }}
                />
              ) : null}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={coverImg}
                  onChange={(e) => {
                    setCoverImg(e.target.value);
                    setDirty(true);
                  }}
                  placeholder="/media/... 或 https://..."
                  className="apple-input flex-1 px-3 py-2 text-xs"
                />
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const compressed = await compressImageForKv(f);
                      const fd = new FormData();
                      fd.append('file', compressed);
                      const res = await apiFetch<{ success: boolean; item: MediaItem }>('/api/admin/media', {
                        method: 'POST',
                        body: fd,
                      });
                      setCoverImg(res.item.url);
                      setDirty(true);
                      showToast('封面图已上传', 'success');
                    } catch (err) {
                      showToast(err instanceof Error ? err.message : '封面上传失败', 'error');
                    }
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="apple-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
                文章摘要（留空保存时自动从正文提取）
              </label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  setDirty(true);
                }}
                className="apple-input w-full px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>所属分类</label>
              <input
                type="text"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setDirty(true);
                }}
                placeholder="如：技术折腾 / 独立开发 / 思考随笔"
                className="apple-input w-full px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>标签集（回车添加）</label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t, i) => (
                  <span
                    key={`${t}-${i}`}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs border"
                    style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)' }}
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => {
                        setTags((prev) => prev.filter((_, idx) => idx !== i));
                        setDirty(true);
                      }}
                      className="cursor-pointer opacity-60 hover:opacity-100"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newTag.trim()) {
                    e.preventDefault();
                    setTags((prev) => [...prev, newTag.trim()]);
                    setNewTag('');
                    setDirty(true);
                  }
                }}
                placeholder="+ 输入标签后按回车"
                className="apple-input w-full px-3 py-1.5 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>SEO 权重 (0.1~1.0)</label>
                <input
                  type="number"
                  step={0.1}
                  min={0.1}
                  max={1.0}
                  value={priority}
                  onChange={(e) => {
                    setPriority(Math.min(1, Math.max(0.1, Number(e.target.value) || 0.7)));
                    setDirty(true);
                  }}
                  className="apple-input w-full px-3 py-1.5 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>更新频率</label>
                <select
                  value={changefreq}
                  onChange={(e) => {
                    setChangefreq(e.target.value as SitemapChangeFreq);
                    setDirty(true);
                  }}
                  className="apple-input w-full px-2.5 py-1.5 text-xs"
                >
                  <option value="daily">daily</option>
                  <option value="weekly">weekly</option>
                  <option value="monthly">monthly</option>
                  <option value="yearly">yearly</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={commentsEnabled}
                onChange={(e) => {
                  setCommentsEnabled(e.target.checked);
                  setDirty(true);
                }}
                className="accent-[var(--accent)]"
              />
              <span>允许读者评论本文</span>
            </label>

            {currentId ? (
              <div className="pt-4 border-t" style={{ borderColor: 'var(--border-soft)' }}>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="w-full py-2 rounded-xl text-xs font-medium border inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  style={{ borderColor: 'var(--danger)', color: 'var(--danger)', background: 'var(--danger-soft)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" /> 永久删除本文
                </button>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
