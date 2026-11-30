import { useEffect, useRef, useState } from 'react';
import { Copy, ImagePlus, Trash2 } from 'lucide-react';
import type { MediaItem } from '../../../shared/types';
import { apiFetch } from '../../lib/api';
import { compressImageForKv } from '../../lib/imageCompress';
import { useToast } from '../../lib/toast';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MediaPanel({ onChanged }: { onChanged: () => void }) {
  const { showToast } = useToast();
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ success: boolean; items: MediaItem[] }>('/api/admin/media');
      setItems(res.items || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '加载媒体库失败', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    let okCount = 0;
    try {
      for (const file of Array.from(files)) {
        const compressed = await compressImageForKv(file);
        const fd = new FormData();
        fd.append('file', compressed);
        await apiFetch('/api/admin/media', { method: 'POST', body: fd });
        okCount++;
      }
      showToast(`成功压缩并上传 ${okCount} 张图片至 KV`, 'success');
      load();
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '上传失败', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (item: MediaItem) => {
    if (!window.confirm(`确定删除图片 ${item.filename} 吗？已引用该图的文章将无法显示此图。`)) return;
    try {
      await apiFetch(`/api/admin/media/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      showToast('图片已删除', 'success');
      load();
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '删除失败', 'error');
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`已复制${label}`, 'success');
    } catch {
      showToast('复制失败', 'error');
    }
  };

  const totalBytes = items.reduce((sum, i) => sum + i.size, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">KV 轻媒体库</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            上传图片时自动在浏览器转为 WebP 压缩（单图限 ≤ 2MB），通过 /media/:id 边缘永久强缓存分发。
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono" style={{ color: 'var(--muted)' }}>
            {items.length} 项 · {formatBytes(totalBytes)}
          </span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="apple-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ImagePlus className="w-4 h-4" />
            <span>{uploading ? '压缩上传中...' : '上传图片'}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bento-card p-10 text-center text-sm" style={{ color: 'var(--muted)' }}>
          加载中...
        </div>
      ) : items.length === 0 ? (
        <div
          onClick={() => fileRef.current?.click()}
          className="bento-card p-14 text-center space-y-2 border-dashed cursor-pointer"
        >
          <ImagePlus className="w-8 h-8 mx-auto opacity-50" />
          <p className="text-sm font-medium">还没有上传图片，点击选择文件上传</p>
          <p className="text-xs" style={{ color: 'var(--muted)' }}>
            你也可以在文章编辑器里直接 Ctrl+V 粘贴截图自动存入这里
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div key={item.id} className="bento-card overflow-hidden flex flex-col">
              <div
                className="aspect-video bg-black/5 flex items-center justify-center overflow-hidden border-b"
                style={{ borderColor: 'var(--card-border)' }}
              >
                <img src={item.url} alt={item.filename} className="w-full h-full object-cover" loading="lazy" />
              </div>
              <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-semibold truncate">{item.filename}</div>
                  <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--muted)' }}>
                    {formatBytes(item.size)} · {item.createdAt.slice(0, 10)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => copyText(item.url, '图片路径')}
                    className="apple-btn-secondary flex-1 py-1.5 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> 路径
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(`![${item.filename}](${item.url})`, 'Markdown 语法')}
                    className="apple-btn-secondary flex-1 py-1.5 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> MD
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    className="p-1.5 rounded-full border cursor-pointer"
                    style={{ borderColor: 'var(--card-border)', color: 'var(--danger)' }}
                    title="删除图片"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
