import { ArrowLeft, Share2, Check } from 'lucide-react';
import { useState } from 'react';
import type { SiteConfig } from '../../shared/types';
import { Link } from '../lib/router';
import { ThemeSwitch } from './ThemeSwitch';

interface NavbarProps {
  siteConfig: SiteConfig;
  articleMode?: {
    title: string;
    showStickyTitle: boolean;
  };
}

export function Navbar({ siteConfig, articleMode }: NavbarProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <header
      className="sticky top-0 z-50 border-b backdrop-blur-2xl"
      style={{
        background: 'var(--nav-bg)',
        borderColor: 'var(--card-border)',
      }}
    >
      <div className="max-w-[1060px] mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {articleMode ? (
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-full border transition-colors hover:opacity-80"
              style={{
                background: 'var(--card-bg-subtle)',
                borderColor: 'var(--card-border)',
                color: 'var(--fg)',
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>首页</span>
            </Link>
          ) : null}

          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            {siteConfig.logoUrl ? (
              <img
                src={siteConfig.logoUrl}
                alt={siteConfig.siteName}
                className="w-8 h-8 rounded-xl object-cover border"
                style={{ borderColor: 'var(--card-border)' }}
              />
            ) : (
              <span
                className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold tracking-tight transition-transform group-hover:scale-105"
                style={{
                  background: 'var(--fg)',
                  color: 'var(--bg)',
                }}
              >
                {siteConfig.monogram || 'FL'}
              </span>
            )}
            <span className="font-semibold text-[15px] tracking-tight" style={{ color: 'var(--fg)' }}>
              {siteConfig.siteName}
            </span>
            {siteConfig.subtitle ? (
              <span
                className="hidden sm:inline-block text-xs font-medium px-2 py-0.5 rounded-full"
                style={{
                  background: 'var(--card-bg-subtle)',
                  color: 'var(--muted)',
                  border: '1px solid var(--card-border)',
                }}
              >
                {siteConfig.subtitle}
              </span>
            ) : null}
          </Link>
        </div>

        {articleMode ? (
          <div
            className="hidden md:block flex-1 text-center truncate text-sm font-medium transition-opacity duration-200 px-4"
            style={{
              color: 'var(--fg-2)',
              opacity: articleMode.showStickyTitle ? 1 : 0,
              pointerEvents: articleMode.showStickyTitle ? 'auto' : 'none',
            }}
          >
            {articleMode.title}
          </div>
        ) : (
          <nav className="hidden md:flex items-center gap-1" aria-label="主导航">
            {siteConfig.navItems.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors hover:opacity-100 opacity-75"
                style={{ color: 'var(--fg)' }}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-2.5 shrink-0">
          {articleMode ? (
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border cursor-pointer transition-colors"
              style={{
                background: 'var(--card-bg-subtle)',
                borderColor: 'var(--card-border)',
                color: copied ? 'var(--success)' : 'var(--fg-2)',
              }}
              title="复制本文链接"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? '已复制' : '分享'}</span>
            </button>
          ) : null}
          <ThemeSwitch />
        </div>
      </div>
    </header>
  );
}
