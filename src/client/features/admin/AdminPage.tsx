import { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  X,
} from 'lucide-react';
import type {
  GitHubSyncCache,
  HomeLayoutConfig,
  SiteConfig,
  SystemStatus,
} from '../../../shared/types';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import { ApiError, apiFetch } from '../../lib/api';
import { Link, useRouter } from '../../lib/router';
import { useToast } from '../../lib/toast';
import { ArticlesPanel, type EnrichedArticle } from './ArticlesPanel';
import { BentoEditorPanel } from './BentoEditorPanel';
import { CommentsPanel } from './CommentsPanel';
import { MediaPanel } from './MediaPanel';
import { SettingsPanel } from './SettingsPanel';

type TabKey = 'bento' | 'articles' | 'comments' | 'media' | 'settings';

export function AdminPage() {
  const { navigate } = useRouter();
  const { showToast } = useToast();

  const [tab, setTab] = useState<TabKey>('bento');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);
  const [homeConfig, setHomeConfig] = useState<HomeLayoutConfig | null>(null);
  const [githubCache, setGithubCache] = useState<GitHubSyncCache | null>(null);
  const [articles, setArticles] = useState<EnrichedArticle[]>([]);

  const loadAll = useCallback(async () => {
    try {
      const [stRes, siteRes, homeRes, artRes] = await Promise.all([
        apiFetch<{ success: boolean; data: SystemStatus }>('/api/admin/status'),
        apiFetch<{ success: boolean; data: SiteConfig }>('/api/admin/config/site'),
        apiFetch<{ success: boolean; data: HomeLayoutConfig; githubCache: GitHubSyncCache | null }>(
          '/api/admin/config/home'
        ),
        apiFetch<{ success: boolean; articles: EnrichedArticle[] }>('/api/admin/articles'),
      ]);
      setStatus(stRes.data);
      setSiteConfig(siteRes.data);
      setHomeConfig(homeRes.data);
      setGithubCache(homeRes.githubCache);
      setArticles(artRes.articles || []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        navigate('/login', { replace: true });
        return;
      }
      showToast(err instanceof Error ? err.message : '加载控制台失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [navigate, showToast]);

  useEffect(() => {
    document.title = 'Bento Studio CMS';
    loadAll();
  }, [loadAll]);

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    navigate('/login', { replace: true });
  };

  if (loading || !siteConfig || !homeConfig) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-sm animate-pulse" style={{ color: 'var(--muted)' }}>
          正在进入 Bento Studio...
        </div>
      </div>
    );
  }

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number }> = [
    { key: 'bento', label: '主页模块编辑', icon: <LayoutGrid className="w-4 h-4" /> },
    {
      key: 'articles',
      label: '文章撰写与管理',
      icon: <FileText className="w-4 h-4" />,
      badge: status?.articleCount,
    },
    {
      key: 'comments',
      label: '评论审核管理',
      icon: <MessageSquare className="w-4 h-4" />,
      badge: status?.pendingCommentCount,
    },
    {
      key: 'media',
      label: 'KV 轻媒体库',
      icon: <ImageIcon className="w-4 h-4" />,
      badge: status?.mediaCount,
    },
    { key: 'settings', label: '全站全局设置', icon: <Settings className="w-4 h-4" /> },
  ];

  const SidebarContent = (
    <div className="h-full flex flex-col justify-between p-4">
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center justify-between px-2 pt-1">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold"
              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
            >
              {siteConfig.monogram || 'FL'}
            </span>
            <div>
              <div className="font-bold text-sm leading-tight">{siteConfig.siteName}</div>
              <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                Bento Studio CMS
              </div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg"
            style={{ color: 'var(--muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                style={{
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--fg-2)',
                }}
              >
                <span className="inline-flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 ? (
                  <span
                    className="text-[11px] font-mono px-2 py-0.5 rounded-full"
                    style={{
                      background:
                        item.key === 'comments' ? 'var(--warning-soft)' : 'var(--card-bg-subtle)',
                      color: item.key === 'comments' ? 'var(--warning)' : 'var(--muted)',
                    }}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Status & Actions */}
      <div className="space-y-3 pt-4 border-t" style={{ borderColor: 'var(--border-soft)' }}>
        <div
          className="px-3 py-2 rounded-xl text-xs flex items-center justify-between"
          style={{ background: 'var(--card-bg-subtle)' }}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <span className="w-2 h-2 rounded-full status-dot-live" />
            <span>KV 就绪 · v{status?.version ?? 1}</span>
          </span>
        </div>

        <div className="flex items-center justify-between px-1">
          <ThemeSwitch />
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border cursor-pointer hover:opacity-80"
            style={{ borderColor: 'var(--card-border)', color: 'var(--muted)' }}
          >
            <LogOut className="w-3.5 h-3.5" /> 登出
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Fixed Sidebar */}
      <aside
        className="hidden lg:block w-[250px] shrink-0 fixed inset-y-0 left-0 border-r backdrop-blur-2xl z-30"
        style={{ background: 'var(--sidebar-bg)', borderColor: 'var(--card-border)' }}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {sidebarOpen ? (
        <div
          className="lg:hidden fixed inset-0 z-50 flex backdrop-blur-sm"
          style={{ background: 'var(--modal-overlay)' }}
          onClick={() => setSidebarOpen(false)}
        >
          <aside
            className="w-[260px] h-full border-r"
            style={{ background: 'var(--surface)', borderColor: 'var(--card-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {SidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content Workspace */}
      <div className="flex-1 lg:pl-[250px] min-w-0 flex flex-col">
        {/* Mobile Header */}
        <header
          className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between border-b backdrop-blur-xl"
          style={{ background: 'var(--nav-bg)', borderColor: 'var(--card-border)' }}
        >
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl border"
            style={{ borderColor: 'var(--card-border)' }}
          >
            <Menu className="w-4 h-4" />
          </button>
          <span className="font-semibold text-sm">Bento Studio</span>
          <ThemeSwitch />
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-5 sm:px-8 py-8">
          {tab === 'bento' ? (
            <BentoEditorPanel
              initialConfig={homeConfig}
              initialGithubCache={githubCache}
              onSaved={(next) => {
                setHomeConfig(next);
                loadAll();
              }}
            />
          ) : null}

          {tab === 'articles' ? (
            <ArticlesPanel articles={articles} onRefresh={loadAll} />
          ) : null}

          {tab === 'comments' ? <CommentsPanel onChanged={loadAll} /> : null}

          {tab === 'media' ? <MediaPanel onChanged={loadAll} /> : null}

          {tab === 'settings' ? (
            <SettingsPanel
              initialConfig={siteConfig}
              status={status}
              onSaved={(next) => {
                setSiteConfig(next);
                loadAll();
              }}
              onRefreshAll={loadAll}
            />
          ) : null}
        </main>
      </div>
    </div>
  );
}
