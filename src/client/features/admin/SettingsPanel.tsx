import { useRef, useState } from 'react';
import {
  Download,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MediaItem, SiteConfig, SystemStatus } from '../../../shared/types';
import { apiFetch } from '../../lib/api';
import { compressImageForKv } from '../../lib/imageCompress';
import { useToast } from '../../lib/toast';

interface SettingsPanelProps {
  initialConfig: SiteConfig;
  status: SystemStatus | null;
  onSaved: (next: SiteConfig) => void;
  onRefreshAll: () => void;
}

export function SettingsPanel({
  initialConfig,
  status,
  onSaved,
  onRefreshAll,
}: SettingsPanelProps) {
  const { showToast } = useToast();
  const [config, setConfig] = useState<SiteConfig>(initialConfig);
  const [saving, setSaving] = useState(false);
  const [purging, setPurging] = useState(false);
  const [importing, setImporting] = useState(false);
  const logoFileRef = useRef<HTMLInputElement>(null);
  const backupFileRef = useRef<HTMLInputElement>(null);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiFetch<{ success: boolean; data: SiteConfig; message: string }>(
        '/api/admin/config/site',
        {
          method: 'PUT',
          body: JSON.stringify(config),
        }
      );
      setConfig(res.data);
      onSaved(res.data);
      showToast(res.message || '全局设置已保存并立即生效', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLogo = async (file: File) => {
    try {
      const compressed = await compressImageForKv(file);
      const fd = new FormData();
      fd.append('file', compressed);
      const res = await apiFetch<{ success: boolean; item: MediaItem }>('/api/admin/media', {
        method: 'POST',
        body: fd,
      });
      setConfig((prev) => ({ ...prev, logoUrl: res.item.url }));
      showToast('站点 Logo 已上传，请点击保存设置生效', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '上传失败', 'error');
    }
  };

  const handlePurgeCache = async () => {
    setPurging(true);
    try {
      const res = await apiFetch<{ success: boolean; message: string }>('/api/admin/cache/purge', {
        method: 'POST',
      });
      showToast(res.message, 'success');
      onRefreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '刷新缓存失败', 'error');
    } finally {
      setPurging(false);
    }
  };

  const handleExportBackup = () => {
    window.location.href = '/api/admin/backup';
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const artCount = Array.isArray(parsed.articles) ? parsed.articles.length : 0;
      if (
        !window.confirm(
          `确认从备份文件导入吗？将覆盖站点配置、主页 Bento 配置并恢复 ${artCount} 篇文章与关联评论。`
        )
      ) {
        return;
      }
      setImporting(true);
      const res = await apiFetch<{ success: boolean; message: string }>('/api/admin/backup', {
        method: 'POST',
        body: text,
      });
      showToast(res.message, 'success');
      onRefreshAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '备份文件解析或导入失败', 'error');
    } finally {
      setImporting(false);
    }
  };

  const writePct = status
    ? Math.min(100, Math.round((status.dailyPublicWrites / status.dailyPublicWriteSoftLimit) * 100))
    : 0;

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">全站全局设置与灾备</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            管理站点名称、导航菜单、SEO 元数据、评论审核策略、KV 配额状态与一键 JSON 备份恢复。
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="apple-btn-primary px-5 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer self-start"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? '保存中...' : '保存全局设置'}</span>
        </button>
      </div>

      {/* ─── Site Identity & SEO ─── */}
      <section className="bento-card p-6 space-y-4">
        <h3 className="text-base font-bold border-b pb-3" style={{ borderColor: 'var(--border-soft)' }}>
          站点基础信息与 SEO
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>站点标题（导航栏）</label>
            <input
              type="text"
              value={config.siteName}
              onChange={(e) => setConfig((p) => ({ ...p, siteName: e.target.value }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>浏览器标签页标题</label>
            <input
              type="text"
              value={config.browserTitle}
              onChange={(e) => setConfig((p) => ({ ...p, browserTitle: e.target.value }))}
              placeholder="如：落叶小屋"
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>Monogram 徽章字母 (1-4字符)</label>
            <input
              type="text"
              maxLength={4}
              value={config.monogram}
              onChange={(e) => setConfig((p) => ({ ...p, monogram: e.target.value }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>导航栏副标签</label>
            <input
              type="text"
              value={config.subtitle}
              onChange={(e) => setConfig((p) => ({ ...p, subtitle: e.target.value }))}
              placeholder="如 Craft / Blog"
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>作者名称（用于 RSS &amp; 博主回复徽章）</label>
            <input
              type="text"
              value={config.authorName}
              onChange={(e) => setConfig((p) => ({ ...p, authorName: e.target.value }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>站点主域名（含 https://，留空自动推断）</label>
            <input
              type="text"
              value={config.siteUrl}
              onChange={(e) => setConfig((p) => ({ ...p, siteUrl: e.target.value }))}
              placeholder="https://blog.example.com"
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>首页每页加载文章数</label>
            <input
              type="number"
              min={3}
              max={50}
              value={config.postsPerPage}
              onChange={(e) =>
                setConfig((p) => ({ ...p, postsPerPage: Math.min(50, Math.max(3, Number(e.target.value) || 10)) }))
              }
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>站点 Logo 图片 URL（可选，留空展示 Monogram）</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={config.logoUrl}
              onChange={(e) => setConfig((p) => ({ ...p, logoUrl: e.target.value }))}
              placeholder="/media/... 或 https://..."
              className="apple-input flex-1 px-3 py-2 text-sm"
            />
            <input
              ref={logoFileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadLogo(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => logoFileRef.current?.click()}
              className="apple-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> 上传 Logo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>SEO 全局描述</label>
            <textarea
              rows={2}
              value={config.siteDescription}
              onChange={(e) => setConfig((p) => ({ ...p, siteDescription: e.target.value }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>SEO 关键词（逗号分隔）</label>
            <textarea
              rows={2}
              value={config.keywords}
              onChange={(e) => setConfig((p) => ({ ...p, keywords: e.target.value }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* ─── Navigation & Social Links ─── */}
      <section className="bento-card p-6 space-y-5">
        <h3 className="text-base font-bold border-b pb-3" style={{ borderColor: 'var(--border-soft)' }}>
          顶部导航栏与页脚社交链接
        </h3>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>顶部导航链接</span>
            <button
              type="button"
              onClick={() =>
                setConfig((p) => ({
                  ...p,
                  navItems: [...p.navItems, { id: `nav-${Date.now()}`, label: '新链接', href: '/#writing' }],
                }))
              }
              className="apple-btn-secondary px-3 py-1 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3" /> 添加导航项
            </button>
          </div>
          {config.navItems.map((item, i) => (
            <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={item.label}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    navItems: p.navItems.map((n, idx) => (idx === i ? { ...n, label: e.target.value } : n)),
                  }))
                }
                placeholder="显示文字"
                className="apple-input col-span-4 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={item.href}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    navItems: p.navItems.map((n, idx) => (idx === i ? { ...n, href: e.target.value } : n)),
                  }))
                }
                placeholder="跳转地址 (如 /#projects 或 https://...)"
                className="apple-input col-span-7 px-3 py-1.5 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() =>
                  setConfig((p) => ({
                    ...p,
                    navItems: p.navItems.filter((_, idx) => idx !== i),
                  }))
                }
                className="col-span-1 flex justify-center opacity-60 hover:opacity-100 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--border-soft)' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold" style={{ color: 'var(--muted)' }}>页脚社交图标</span>
            <button
              type="button"
              onClick={() =>
                setConfig((p) => ({
                  ...p,
                  socialLinks: [
                    ...p.socialLinks,
                    { id: `soc-${Date.now()}`, platform: 'custom', label: '网站', url: 'https://' },
                  ],
                }))
              }
              className="apple-btn-secondary px-3 py-1 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3" /> 添加社交链接
            </button>
          </div>
          {config.socialLinks.map((soc, i) => (
            <div key={soc.id} className="grid grid-cols-12 gap-2 items-center">
              <select
                value={soc.platform}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    socialLinks: p.socialLinks.map((s, idx) =>
                      idx === i ? { ...s, platform: e.target.value as SiteConfig['socialLinks'][number]['platform'] } : s
                    ),
                  }))
                }
                className="apple-input col-span-3 px-2.5 py-1.5 text-xs"
              >
                <option value="github">GitHub</option>
                <option value="twitter">X / Twitter</option>
                <option value="email">Email</option>
                <option value="rss">RSS</option>
                <option value="custom">自定义</option>
              </select>
              <input
                type="text"
                value={soc.label}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    socialLinks: p.socialLinks.map((s, idx) => (idx === i ? { ...s, label: e.target.value } : s)),
                  }))
                }
                placeholder="标签"
                className="apple-input col-span-3 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={soc.url}
                onChange={(e) =>
                  setConfig((p) => ({
                    ...p,
                    socialLinks: p.socialLinks.map((s, idx) => (idx === i ? { ...s, url: e.target.value } : s)),
                  }))
                }
                placeholder="链接 URL 或邮箱"
                className="apple-input col-span-5 px-3 py-1.5 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() =>
                  setConfig((p) => ({
                    ...p,
                    socialLinks: p.socialLinks.filter((_, idx) => idx !== i),
                  }))
                }
                className="col-span-1 flex justify-center opacity-60 hover:opacity-100 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t" style={{ borderColor: 'var(--border-soft)' }}>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>页脚版权文案</label>
            <input
              type="text"
              value={config.footerText}
              onChange={(e) => setConfig((p) => ({ ...p, footerText: e.target.value }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>ICP / 公安备案号（选填）</label>
            <input
              type="text"
              value={config.icpRecord}
              onChange={(e) => setConfig((p) => ({ ...p, icpRecord: e.target.value }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1 md:col-span-2">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>文章底部版权许可声明</label>
            <input
              type="text"
              value={config.copyrightNotice}
              onChange={(e) => setConfig((p) => ({ ...p, copyrightNotice: e.target.value }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>
      </section>

      {/* ─── Comments Policy & Custom Head ─── */}
      <section className="bento-card p-6 space-y-4">
        <h3 className="text-base font-bold border-b pb-3" style={{ borderColor: 'var(--border-soft)' }}>
          互动策略与自定义脚本注入
        </h3>
        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={config.commentsEnabled}
              onChange={(e) => setConfig((p) => ({ ...p, commentsEnabled: e.target.checked }))}
              className="accent-[var(--accent)]"
            />
            <span>全站开启原生评论系统</span>
          </label>
          <div className="flex items-center gap-2 text-sm">
            <span style={{ color: 'var(--muted)' }}>审核策略：</span>
            <select
              value={config.commentModeration}
              onChange={(e) =>
                setConfig((p) => ({ ...p, commentModeration: e.target.value as 'manual' | 'auto' }))
              }
              className="apple-input px-3 py-1.5 text-xs"
            >
              <option value="manual">先审后发（推荐，防垃圾评论）</option>
              <option value="auto">直接发布（事后可删）</option>
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
            自定义 &lt;head&gt; HTML（如分析脚本、验证 Meta 标签）
          </label>
          <textarea
            rows={3}
            value={config.customHeadHtml}
            onChange={(e) => setConfig((p) => ({ ...p, customHeadHtml: e.target.value }))}
            placeholder="<!-- 可选统计脚本或额外 meta 标签 -->"
            className="apple-input w-full px-3 py-2 text-xs font-mono"
          />
        </div>
      </section>

      {/* ─── Quota Monitor, Cache & Backup ─── */}
      <section className="bento-card p-6 space-y-5">
        <h3 className="text-base font-bold border-b pb-3" style={{ borderColor: 'var(--border-soft)' }}>
          KV 配额保护、边缘缓存与全站灾备
        </h3>

        {status ? (
          <div
            className="p-4 rounded-2xl border space-y-2.5"
            style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)' }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">今日公开互动 KV 写入配额水位</span>
              <span className="font-mono" style={{ color: status.viewWriteDegraded ? 'var(--warning)' : 'var(--success)' }}>
                {status.dailyPublicWrites} / {status.dailyPublicWriteSoftLimit}（软保护线，留足后台额度）
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--border-soft)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${writePct}%`,
                  background: status.viewWriteDegraded ? 'var(--warning)' : 'var(--accent)',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--muted)' }}>
              <span>当前边缘缓存版本号：v{status.version}</span>
              <span>
                {status.viewWriteDegraded
                  ? '已触发软保护：自动暂停低优先级浏览量写入'
                  : '配额健康：所有写入正常'}
              </span>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={purging}
            onClick={handlePurgeCache}
            className="apple-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${purging ? 'animate-spin' : ''}`} />
            <span>
              {status?.zonePurgeConfigured
                ? '刷新缓存版本 + 清空 Cloudflare CDN'
                : '立即递增边缘缓存版本'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportBackup}
            className="apple-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> 一键导出全站 JSON 备份
          </button>

          <input
            ref={backupFileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportBackup(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => backupFileRef.current?.click()}
            className="apple-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{importing ? '导入恢复中...' : '从 JSON 备份一键恢复'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
