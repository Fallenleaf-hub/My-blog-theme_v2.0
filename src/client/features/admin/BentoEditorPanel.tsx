import { useRef, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ExternalLink,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { GitHubSyncCache, HomeLayoutConfig, MediaItem } from '../../../shared/types';
import { apiFetch } from '../../lib/api';
import { compressImageForKv } from '../../lib/imageCompress';
import { useToast } from '../../lib/toast';

type ModuleKey = 'identity' | 'starProject' | 'gear' | 'memo' | 'pulse';

interface BentoEditorPanelProps {
  initialConfig: HomeLayoutConfig;
  initialGithubCache: GitHubSyncCache | null;
  onSaved: (next: HomeLayoutConfig) => void;
}

function ModuleToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1.5 sm:gap-2 text-xs font-medium cursor-pointer select-none shrink-0 whitespace-nowrap"
    >
      <span style={{ color: checked ? 'var(--success)' : 'var(--muted)' }}>
        <span className="sm:hidden">{checked ? '显示' : '隐藏'}</span>
        <span className="hidden sm:inline">{checked ? `${label}：显示中` : `${label}：已隐藏`}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 accent-[var(--accent)] cursor-pointer shrink-0"
      />
    </label>
  );
}

function CollapsibleSection({
  title,
  description,
  toggleLabel,
  enabled,
  onToggleEnabled,
  expanded,
  onToggleExpanded,
  bodyClassName = 'space-y-4',
  children,
}: {
  title: string;
  description: string;
  toggleLabel: string;
  enabled: boolean;
  onToggleEnabled: (v: boolean) => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section className="bento-card p-5 sm:p-6">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={onToggleExpanded}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggleExpanded();
          }
        }}
        className={`flex items-center justify-between gap-3 cursor-pointer select-none ${
          expanded ? 'border-b pb-4 mb-5' : ''
        }`}
        style={{ borderColor: 'var(--border-soft)' }}
      >
        <div className="min-w-0">
          <h3 className="text-base font-bold leading-snug">{title}</h3>
          <p className="text-xs mt-0.5 line-clamp-1 sm:line-clamp-none" style={{ color: 'var(--muted)' }}>
            {description}
          </p>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <ModuleToggle label={toggleLabel} checked={enabled} onChange={onToggleEnabled} />
          <button
            type="button"
            aria-label={expanded ? `折叠${title}` : `展开${title}`}
            title={expanded ? '折叠板块' : '展开板块'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpanded();
            }}
            className="w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer shrink-0"
            style={{
              background: 'var(--card-bg-subtle)',
              borderColor: 'var(--card-border)',
              color: 'var(--fg-2)',
            }}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {expanded ? <div className={bodyClassName}>{children}</div> : null}
    </section>
  );
}

export function BentoEditorPanel({
  initialConfig,
  initialGithubCache,
  onSaved,
}: BentoEditorPanelProps) {
  const { showToast } = useToast();
  const [config, setConfig] = useState<HomeLayoutConfig>(initialConfig);
  const [githubCache, setGithubCache] = useState<GitHubSyncCache | null>(initialGithubCache);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingGh, setSyncingGh] = useState(false);
  const [newIdentityTag, setNewIdentityTag] = useState('');
  const [newProjectTag, setNewProjectTag] = useState('');
  const [newFeature, setNewFeature] = useState('');
  const [expanded, setExpanded] = useState<Record<ModuleKey, boolean>>({
    identity: true,
    starProject: false,
    gear: false,
    memo: false,
    pulse: false,
  });
  const avatarFileRef = useRef<HTMLInputElement>(null);

  const toggleSection = (key: ModuleKey) => {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allExpanded = Object.values(expanded).every(Boolean);
  const toggleAllSections = () => {
    const next = !allExpanded;
    setExpanded({
      identity: next,
      starProject: next,
      gear: next,
      memo: next,
      pulse: next,
    });
  };

  const patch = (updater: (prev: HomeLayoutConfig) => HomeLayoutConfig) => {
    setConfig((prev) => updater(prev));
    setDirty(true);
  };

  const handleUploadAvatar = async (file: File) => {
    try {
      const compressed = await compressImageForKv(file);
      const fd = new FormData();
      fd.append('file', compressed);
      const res = await apiFetch<{ success: boolean; item: MediaItem }>('/api/admin/media', {
        method: 'POST',
        body: fd,
      });
      patch((p) => ({ ...p, identity: { ...p.identity, avatar: res.item.url } }));
      showToast('头像已压缩上传至 KV 媒体库', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '头像上传失败', 'error');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await apiFetch<{ success: boolean; data: HomeLayoutConfig; message: string }>(
        '/api/admin/config/home',
        {
          method: 'PUT',
          body: JSON.stringify(config),
        }
      );
      setConfig(res.data);
      setDirty(false);
      onSaved(res.data);
      showToast(res.message || '主页配置已保存并立即生效', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSyncGitHub = async () => {
    setSyncingGh(true);
    try {
      if (dirty) {
        await apiFetch('/api/admin/config/home', {
          method: 'PUT',
          body: JSON.stringify(config),
        });
        setDirty(false);
      }
      const res = await apiFetch<{ success: boolean; data: GitHubSyncCache }>('/api/admin/github/sync', {
        method: 'POST',
      });
      setGithubCache(res.data);
      showToast(
        res.data.error
          ? `同步完成（部分提示：${res.data.error}）`
          : 'GitHub 数据已刷新并写入边缘缓存',
        res.data.error ? 'info' : 'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'GitHub 同步失败', 'error');
    } finally {
      setSyncingGh(false);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">主页模块编辑 (Bento Studio)</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--muted)' }}>
            前台首页 5 大 Bento 卡片的所有内容与开关均在此实时管理，保存后秒级生效。
          </p>
        </div>
        <div className="flex items-center gap-2 self-start flex-wrap">
          <button
            type="button"
            onClick={toggleAllSections}
            className="apple-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            {allExpanded ? (
              <>
                <ChevronsDownUp className="w-3.5 h-3.5 shrink-0" /> 全部折叠
              </>
            ) : (
              <>
                <ChevronsUpDown className="w-3.5 h-3.5 shrink-0" /> 全部展开
              </>
            )}
          </button>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="apple-btn-secondary px-4 py-2 text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" /> 预览前台首页
          </a>
        </div>
      </div>

      {/* ─── Module 1: Identity ─── */}
      <CollapsibleSection
        title="1. 关于与个人身份 (Identity Card)"
        description="首页左上主卡片：头像、Slogan、状态徽章与标签池"
        toggleLabel="身份卡片"
        enabled={config.modules.identity}
        onToggleEnabled={(v) => patch((p) => ({ ...p, modules: { ...p.modules, identity: v } }))}
        expanded={expanded.identity}
        onToggleExpanded={() => toggleSection('identity')}
        bodyClassName="space-y-5"
      >

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>头像 URL 或直接上传</label>
            <div className="flex items-center gap-2">
              {config.identity.avatar ? (
                <img
                  src={config.identity.avatar}
                  alt="avatar"
                  className="w-10 h-10 rounded-xl object-cover border shrink-0"
                  style={{ borderColor: 'var(--card-border)' }}
                />
              ) : null}
              <input
                type="text"
                value={config.identity.avatar}
                onChange={(e) => patch((p) => ({ ...p, identity: { ...p.identity, avatar: e.target.value } }))}
                placeholder="https://... 或 /media/..."
                className="apple-input flex-1 px-3 py-2 text-sm"
              />
              <input
                ref={avatarFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadAvatar(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => avatarFileRef.current?.click()}
                className="apple-btn-secondary px-3 py-2 text-xs inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5" /> 上传
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>显示昵称</label>
            <input
              type="text"
              value={config.identity.name}
              onChange={(e) => patch((p) => ({ ...p, identity: { ...p.identity, name: e.target.value } }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>主标语 Slogan（支持换行）</label>
            <textarea
              rows={2}
              value={config.identity.slogan}
              onChange={(e) => patch((p) => ({ ...p, identity: { ...p.identity, slogan: e.target.value } }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>“正在折腾”实时状态徽章</label>
            <input
              type="text"
              value={config.identity.status}
              onChange={(e) => patch((p) => ({ ...p, identity: { ...p.identity, status: e.target.value } }))}
              placeholder="例如：正在折腾 Multi-Agent 系统 & 独立产品"
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>自我陈述 Bio</label>
          <textarea
            rows={3}
            value={config.identity.bio}
            onChange={(e) => patch((p) => ({ ...p, identity: { ...p.identity, bio: e.target.value } }))}
            className="apple-input w-full px-3 py-2 text-sm"
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>底部身份标签池（点击删除，回车添加）</label>
          <div className="flex flex-wrap gap-2">
            {config.identity.tags.map((tag, i) => (
              <span
                key={`${tag}-${i}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs border"
                style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)' }}
              >
                {tag}
                <button
                  type="button"
                  onClick={() =>
                    patch((p) => ({
                      ...p,
                      identity: { ...p.identity, tags: p.identity.tags.filter((_, idx) => idx !== i) },
                    }))
                  }
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <input
              type="text"
              value={newIdentityTag}
              onChange={(e) => setNewIdentityTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newIdentityTag.trim()) {
                  e.preventDefault();
                  const val = newIdentityTag.trim();
                  patch((p) => ({ ...p, identity: { ...p.identity, tags: [...p.identity.tags, val] } }));
                  setNewIdentityTag('');
                }
              }}
              placeholder="+ 输入标签后回车"
              className="apple-input px-3 py-1 text-xs w-40"
            />
          </div>
        </div>
      </CollapsibleSection>

      {/* ─── Module 2: Star Project ─── */}
      <CollapsibleSection
        title="2. 明星代表项目 (Star Project Card)"
        description="支持终端流水线可视化、详情弹窗与 GitHub Star 自动同步"
        toggleLabel="项目卡片"
        enabled={config.modules.starProject}
        onToggleEnabled={(v) => patch((p) => ({ ...p, modules: { ...p.modules, starProject: v } }))}
        expanded={expanded.starProject}
        onToggleExpanded={() => toggleSection('starProject')}
        bodyClassName="space-y-5"
      >

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>眉标 Eyebrow</label>
            <input
              type="text"
              value={config.starProject.eyebrow}
              onChange={(e) => patch((p) => ({ ...p, starProject: { ...p.starProject, eyebrow: e.target.value } }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>项目名称</label>
            <input
              type="text"
              value={config.starProject.title}
              onChange={(e) => patch((p) => ({ ...p, starProject: { ...p.starProject, title: e.target.value } }))}
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>手动 Star 数</label>
            <input
              type="number"
              min={0}
              value={config.starProject.stars}
              onChange={(e) =>
                patch((p) => ({
                  ...p,
                  starProject: { ...p.starProject, stars: Math.max(0, Number(e.target.value) || 0) },
                }))
              }
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>
              GitHub 仓库（格式：owner/repo，用于自动同步 Star）
            </label>
            <input
              type="text"
              value={config.starProject.githubRepo}
              onChange={(e) => patch((p) => ({ ...p, starProject: { ...p.starProject, githubRepo: e.target.value } }))}
              placeholder="例如：Fallenleaf-hub/My-blog-theme"
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium pb-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={config.starProject.syncGithubStars}
              onChange={(e) =>
                patch((p) => ({ ...p, starProject: { ...p.starProject, syncGithubStars: e.target.checked } }))
              }
              className="accent-[var(--accent)]"
            />
            <span>自动同步真实 GitHub Star（关闭则使用上方手动值）</span>
          </label>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>项目简介</label>
          <textarea
            rows={2}
            value={config.starProject.description}
            onChange={(e) => patch((p) => ({ ...p, starProject: { ...p.starProject, description: e.target.value } }))}
            className="apple-input w-full px-3 py-2 text-sm"
          />
        </div>

        {/* Pipeline Nodes */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-medium leading-snug" style={{ color: 'var(--muted)' }}>
              模拟终端流程节点（勾选设置当前高亮节点）
            </label>
            <button
              type="button"
              onClick={() =>
                patch((p) => ({
                  ...p,
                  starProject: {
                    ...p.starProject,
                    pipelineSteps: [...p.starProject.pipelineSteps, { name: 'New Step', active: false }],
                  },
                }))
              }
              className="apple-btn-secondary px-3 py-1 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3 h-3 shrink-0" /> 添加节点
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {config.starProject.pipelineSteps.map((step, i) => (
              <div
                key={i}
                className="flex items-center gap-2 p-2 rounded-xl border"
                style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)' }}
              >
                <input
                  type="checkbox"
                  checked={step.active}
                  title="高亮此节点"
                  onChange={(e) =>
                    patch((p) => ({
                      ...p,
                      starProject: {
                        ...p.starProject,
                        pipelineSteps: p.starProject.pipelineSteps.map((s, idx) =>
                          idx === i ? { ...s, active: e.target.checked } : s
                        ),
                      },
                    }))
                  }
                  className="accent-[var(--accent)]"
                />
                <input
                  type="text"
                  value={step.name}
                  onChange={(e) =>
                    patch((p) => ({
                      ...p,
                      starProject: {
                        ...p.starProject,
                        pipelineSteps: p.starProject.pipelineSteps.map((s, idx) =>
                          idx === i ? { ...s, name: e.target.value } : s
                        ),
                      },
                    }))
                  }
                  className="apple-input flex-1 px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    patch((p) => ({
                      ...p,
                      starProject: {
                        ...p.starProject,
                        pipelineSteps: p.starProject.pipelineSteps.filter((_, idx) => idx !== i),
                      },
                    }))
                  }
                  className="opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <input
              type="text"
              value={config.starProject.pipelineStatus}
              onChange={(e) => patch((p) => ({ ...p, starProject: { ...p.starProject, pipelineStatus: e.target.value } }))}
              placeholder="终端标题栏状态文本"
              className="apple-input px-3 py-2 text-xs font-mono"
            />
            <input
              type="text"
              value={config.starProject.pipelineSubtext}
              onChange={(e) => patch((p) => ({ ...p, starProject: { ...p.starProject, pipelineSubtext: e.target.value } }))}
              placeholder="终端底部绿色输出文本"
              className="apple-input px-3 py-2 text-xs font-mono"
            />
          </div>
        </div>

        {/* Project Tags */}
        <div className="space-y-2">
          <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>项目技术栈标签</label>
          <div className="flex flex-wrap gap-2">
            {config.starProject.tags.map((t, i) => (
              <span
                key={`${t}-${i}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border"
                style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)' }}
              >
                {t}
                <button
                  type="button"
                  onClick={() =>
                    patch((p) => ({
                      ...p,
                      starProject: { ...p.starProject, tags: p.starProject.tags.filter((_, idx) => idx !== i) },
                    }))
                  }
                  className="cursor-pointer opacity-60 hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <input
              type="text"
              value={newProjectTag}
              onChange={(e) => setNewProjectTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newProjectTag.trim()) {
                  e.preventDefault();
                  const val = newProjectTag.trim();
                  patch((p) => ({ ...p, starProject: { ...p.starProject, tags: [...p.starProject.tags, val] } }));
                  setNewProjectTag('');
                }
              }}
              placeholder="+ 添加标签回车"
              className="apple-input px-3 py-1 text-xs w-36"
            />
          </div>
        </div>

        {/* Drawer Details */}
        <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--border-soft)' }}>
          <div className="text-xs font-semibold" style={{ color: 'var(--fg)' }}>点击卡片后展开的架构弹窗详情</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              value={config.starProject.drawerDetail.subtitle}
              onChange={(e) =>
                patch((p) => ({
                  ...p,
                  starProject: { ...p.starProject, drawerDetail: { ...p.starProject.drawerDetail, subtitle: e.target.value } },
                }))
              }
              placeholder="弹窗副标题"
              className="apple-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={config.starProject.drawerDetail.demoUrl}
              onChange={(e) =>
                patch((p) => ({
                  ...p,
                  starProject: { ...p.starProject, drawerDetail: { ...p.starProject.drawerDetail, demoUrl: e.target.value } },
                }))
              }
              placeholder="在线演示 URL（选填）"
              className="apple-input px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={config.starProject.drawerDetail.repoUrl}
              onChange={(e) =>
                patch((p) => ({
                  ...p,
                  starProject: { ...p.starProject, drawerDetail: { ...p.starProject.drawerDetail, repoUrl: e.target.value } },
                }))
              }
              placeholder="GitHub 源码 URL"
              className="apple-input px-3 py-2 text-xs"
            />
          </div>
          <textarea
            rows={2}
            value={config.starProject.drawerDetail.painPoint}
            onChange={(e) =>
              patch((p) => ({
                ...p,
                starProject: { ...p.starProject, drawerDetail: { ...p.starProject.drawerDetail, painPoint: e.target.value } },
              }))
            }
            placeholder="设计动机与架构核心理念"
            className="apple-input w-full px-3 py-2 text-xs"
          />
          <div className="space-y-2">
            {config.starProject.drawerDetail.features.map((f, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  type="text"
                  value={f}
                  onChange={(e) =>
                    patch((p) => ({
                      ...p,
                      starProject: {
                        ...p.starProject,
                        drawerDetail: {
                          ...p.starProject.drawerDetail,
                          features: p.starProject.drawerDetail.features.map((item, idx) =>
                            idx === i ? e.target.value : item
                          ),
                        },
                      },
                    }))
                  }
                  className="apple-input flex-1 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    patch((p) => ({
                      ...p,
                      starProject: {
                        ...p.starProject,
                        drawerDetail: {
                          ...p.starProject.drawerDetail,
                          features: p.starProject.drawerDetail.features.filter((_, idx) => idx !== i),
                        },
                      },
                    }))
                  }
                  className="p-1.5 opacity-60 hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                type="text"
                value={newFeature}
                onChange={(e) => setNewFeature(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newFeature.trim()) {
                    e.preventDefault();
                    const v = newFeature.trim();
                    patch((p) => ({
                      ...p,
                      starProject: {
                        ...p.starProject,
                        drawerDetail: {
                          ...p.starProject.drawerDetail,
                          features: [...p.starProject.drawerDetail.features, v],
                        },
                      },
                    }));
                    setNewFeature('');
                  }
                }}
                placeholder="+ 新增核心特性，按回车添加"
                className="apple-input flex-1 px-3 py-1.5 text-xs"
              />
            </div>
          </div>
        </div>
      </CollapsibleSection>

      {/* ─── Module 3: Gear ─── */}
      <CollapsibleSection
        title="3. 装备与日常工具箱 (Digital Gear & Lab)"
        description="展示常用硬件、软件或 AI 工作流清单"
        toggleLabel="装备卡片"
        enabled={config.modules.gear}
        onToggleEnabled={(v) => patch((p) => ({ ...p, modules: { ...p.modules, gear: v } }))}
        expanded={expanded.gear}
        onToggleExpanded={() => toggleSection('gear')}
      >

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={config.gear.title}
            onChange={(e) => patch((p) => ({ ...p, gear: { ...p.gear, title: e.target.value } }))}
            placeholder="卡片标题"
            className="apple-input px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={config.gear.subtitle}
            onChange={(e) => patch((p) => ({ ...p, gear: { ...p.gear, subtitle: e.target.value } }))}
            placeholder="卡片副标题"
            className="apple-input px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={config.gear.footerNote}
            onChange={(e) => patch((p) => ({ ...p, gear: { ...p.gear, footerNote: e.target.value } }))}
            placeholder="底部备注"
            className="apple-input px-3 py-2 text-sm"
          />
        </div>

        <div className="space-y-2">
          {config.gear.items.map((item, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={item.name}
                onChange={(e) =>
                  patch((p) => ({
                    ...p,
                    gear: {
                      ...p.gear,
                      items: p.gear.items.map((g, idx) => (idx === i ? { ...g, name: e.target.value } : g)),
                    },
                  }))
                }
                placeholder="装备/软件名称"
                className="apple-input col-span-5 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={item.tag}
                onChange={(e) =>
                  patch((p) => ({
                    ...p,
                    gear: {
                      ...p.gear,
                      items: p.gear.items.map((g, idx) => (idx === i ? { ...g, tag: e.target.value } : g)),
                    },
                  }))
                }
                placeholder="标签 (如 Main)"
                className="apple-input col-span-3 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={item.url || ''}
                onChange={(e) =>
                  patch((p) => ({
                    ...p,
                    gear: {
                      ...p.gear,
                      items: p.gear.items.map((g, idx) => (idx === i ? { ...g, url: e.target.value } : g)),
                    },
                  }))
                }
                placeholder="可选跳转链接"
                className="apple-input col-span-3 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  patch((p) => ({
                    ...p,
                    gear: { ...p.gear, items: p.gear.items.filter((_, idx) => idx !== i) },
                  }))
                }
                className="col-span-1 flex justify-center opacity-60 hover:opacity-100 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              patch((p) => ({
                ...p,
                gear: { ...p.gear, items: [...p.gear.items, { name: '', tag: 'Tool', url: '' }] },
              }))
            }
            className="apple-btn-secondary px-3.5 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 添加一件装备
          </button>
        </div>
      </CollapsibleSection>

      {/* ─── Module 4: Micro Memo ─── */}
      <CollapsibleSection
        title="4. 即时随想便签 (Micro Memo)"
        description="展示一句最新灵感，支持访客点赞"
        toggleLabel="随想卡片"
        enabled={config.modules.memo}
        onToggleEnabled={(v) => patch((p) => ({ ...p, modules: { ...p.modules, memo: v } }))}
        expanded={expanded.memo}
        onToggleExpanded={() => toggleSection('memo')}
      >

        <textarea
          rows={3}
          value={config.memo.content}
          onChange={(e) => patch((p) => ({ ...p, memo: { ...p.memo, content: e.target.value } }))}
          placeholder="写下今天的一句随想..."
          className="apple-input w-full px-3.5 py-2.5 text-sm"
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>时间与地点元数据</label>
            <input
              type="text"
              value={config.memo.meta}
              onChange={(e) => patch((p) => ({ ...p, memo: { ...p.memo, meta: e.target.value } }))}
              placeholder="例如：昨天 23:42 · 杭州"
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium" style={{ color: 'var(--muted)' }}>点赞数基准（保存时同步写入 KV）</label>
            <input
              type="number"
              min={0}
              value={config.memo.baseLikes}
              onChange={(e) =>
                patch((p) => ({ ...p, memo: { ...p.memo, baseLikes: Math.max(0, Number(e.target.value) || 0) } }))
              }
              className="apple-input w-full px-3 py-2 text-sm"
            />
          </div>
        </div>
      </CollapsibleSection>

      {/* ─── Module 5: Open Source Pulse ─── */}
      <CollapsibleSection
        title="5. 代码活跃与工程脉冲 (Open Source Pulse)"
        description="支持填写 GitHub 用户名自动同步热力图与核心指标，也支持手动覆写"
        toggleLabel="脉冲卡片"
        enabled={config.modules.pulse}
        onToggleEnabled={(v) => patch((p) => ({ ...p, modules: { ...p.modules, pulse: v } }))}
        expanded={expanded.pulse}
        onToggleExpanded={() => toggleSection('pulse')}
      >

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            value={config.pulse.title}
            onChange={(e) => patch((p) => ({ ...p, pulse: { ...p.pulse, title: e.target.value } }))}
            placeholder="卡片标题"
            className="apple-input px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={config.pulse.yearTag}
            onChange={(e) => patch((p) => ({ ...p, pulse: { ...p.pulse, yearTag: e.target.value } }))}
            placeholder="年度标签"
            className="apple-input px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={config.pulse.githubUsername}
            onChange={(e) => patch((p) => ({ ...p, pulse: { ...p.pulse, githubUsername: e.target.value } }))}
            placeholder="GitHub 用户名（选填）"
            className="apple-input px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border" style={{ background: 'var(--card-bg-subtle)', borderColor: 'var(--card-border)' }}>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={config.pulse.syncGithub}
              onChange={(e) => patch((p) => ({ ...p, pulse: { ...p.pulse, syncGithub: e.target.checked } }))}
              className="accent-[var(--accent)]"
            />
            <span>启用 GitHub 自动同步（每 6 小时自动缓存至 KV）</span>
          </label>
          <div className="flex items-center gap-3">
            {githubCache?.fetchedAt ? (
              <span className="text-[11px] font-mono" style={{ color: 'var(--muted)' }}>
                上次同步：{githubCache.fetchedAt.slice(0, 16).replace('T', ' ')}
              </span>
            ) : null}
            <button
              type="button"
              disabled={syncingGh}
              onClick={handleSyncGitHub}
              className="apple-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingGh ? 'animate-spin' : ''}`} />
              <span>{syncingGh ? '同步中...' : '立即同步 GitHub'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {config.pulse.metrics.map((m, idx) => (
            <div key={idx} className="p-3 rounded-xl border space-y-2" style={{ borderColor: 'var(--card-border)' }}>
              <input
                type="text"
                value={m.label}
                onChange={(e) =>
                  patch((p) => ({
                    ...p,
                    pulse: {
                      ...p.pulse,
                      metrics: p.pulse.metrics.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                    },
                  }))
                }
                placeholder="指标名称"
                className="apple-input w-full px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={m.value}
                onChange={(e) =>
                  patch((p) => ({
                    ...p,
                    pulse: {
                      ...p.pulse,
                      metrics: p.pulse.metrics.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                    },
                  }))
                }
                placeholder="数值"
                className="apple-input w-full px-2.5 py-1.5 text-sm font-mono font-bold"
              />
            </div>
          ))}
        </div>
      </CollapsibleSection>

      {/* Mobile Inline Fallback Save Footer when no unsaved changes */}
      {!dirty ? (
        <div className="sm:hidden flex items-center justify-between px-4 py-3 rounded-2xl border" style={{ background: 'var(--card-bg)', borderColor: 'var(--card-border)' }}>
          <span className="text-xs" style={{ color: 'var(--muted)' }}>✓ 所有主页模块已是最新</span>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="apple-btn-secondary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span>{saving ? '保存中...' : '保存'}</span>
          </button>
        </div>
      ) : null}

      {/* Sticky Save Action Bar: hidden on mobile when clean, compact single-line bar on mobile when dirty, floating pill on sm+ */}
      <div
        className={`${
          dirty ? 'flex' : 'hidden sm:flex'
        } fixed bottom-4 left-4 right-4 sm:bottom-5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 lg:left-[calc(50%+125px)] sm:w-max sm:max-w-[calc(100vw-2rem)] z-40 px-3.5 py-2.5 sm:px-5 sm:py-2.5 rounded-2xl sm:rounded-full border shadow-2xl backdrop-blur-2xl items-center justify-between sm:justify-center gap-2.5 sm:gap-3`}
        style={{
          background: 'var(--surface)',
          borderColor: dirty ? 'var(--accent)' : 'var(--card-border-hover)',
        }}
      >
        <span
          className="text-xs font-medium truncate"
          style={{ color: dirty ? 'var(--accent)' : 'var(--muted)' }}
        >
          <span className="sm:hidden">{dirty ? '● 有未保存修改' : '✓ 已最新'}</span>
          <span className="hidden sm:inline whitespace-nowrap">
            {dirty ? '● 存在未保存的修改' : '✓ 所有主页模块已是最新状态'}
          </span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          {dirty ? (
            <button
              type="button"
              onClick={() => {
                setConfig(initialConfig);
                setDirty(false);
              }}
              className="apple-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>重置</span>
            </button>
          ) : null}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="apple-btn-primary px-3.5 sm:px-4 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">{saving ? '保存中...' : '保存'}</span>
            <span className="hidden sm:inline">{saving ? '保存中...' : '保存并立即生效'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
