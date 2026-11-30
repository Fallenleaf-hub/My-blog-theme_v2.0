import { Github, Mail, Rss, Globe, Twitter } from 'lucide-react';
import type { SiteConfig } from '../../shared/types';
import { Link } from '../lib/router';

function SocialIcon({ platform }: { platform: string }) {
  switch (platform) {
    case 'github':
      return <Github className="w-4 h-4" />;
    case 'twitter':
      return <Twitter className="w-4 h-4" />;
    case 'email':
      return <Mail className="w-4 h-4" />;
    case 'rss':
      return <Rss className="w-4 h-4" />;
    default:
      return <Globe className="w-4 h-4" />;
  }
}

export function Footer({ siteConfig }: { siteConfig: SiteConfig }) {
  return (
    <footer
      className="mt-20 border-t py-10"
      style={{ borderColor: 'var(--card-border)' }}
    >
      <div className="max-w-[1060px] mx-auto px-5 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4" style={{ color: 'var(--muted)' }}>
          <span>{siteConfig.footerText || `© ${new Date().getFullYear()} ${siteConfig.siteName}`}</span>
          {siteConfig.icpRecord ? (
            <span className="text-xs opacity-80">{siteConfig.icpRecord}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {siteConfig.socialLinks
            .filter((s) => s.url)
            .map((soc) => (
              <a
                key={soc.id}
                href={soc.platform === 'email' && !soc.url.startsWith('mailto:') ? `mailto:${soc.url}` : soc.url}
                target={soc.platform === 'email' ? undefined : '_blank'}
                rel="noopener noreferrer"
                title={soc.label}
                aria-label={soc.label}
                className="w-9 h-9 rounded-full flex items-center justify-center border transition-all hover:-translate-y-0.5"
                style={{
                  background: 'var(--card-bg)',
                  borderColor: 'var(--card-border)',
                  color: 'var(--fg-2)',
                }}
              >
                <SocialIcon platform={soc.platform} />
              </a>
            ))}
          <Link
            href="/admin"
            className="text-xs px-3 py-1.5 rounded-full border ml-1 opacity-60 hover:opacity-100 transition-opacity"
            style={{
              borderColor: 'var(--card-border)',
              color: 'var(--muted)',
            }}
          >
            Studio
          </Link>
        </div>
      </div>
    </footer>
  );
}
