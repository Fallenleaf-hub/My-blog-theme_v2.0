import { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { renderMarkdown, type TocHeading } from '../lib/markdown';
import { useTheme } from '../lib/theme';

interface MarkdownContentProps {
  markdown: string;
  onHeadingsChange?: (headings: TocHeading[]) => void;
  className?: string;
}

export function MarkdownContent({
  markdown,
  onHeadingsChange,
  className = '',
}: MarkdownContentProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const { html, headings } = useMemo(() => renderMarkdown(markdown), [markdown]);

  useEffect(() => {
    onHeadingsChange?.(headings);
  }, [headings, onHeadingsChange]);

  // Lazy-load and render Mermaid diagrams adapting to Light/Dark theme
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const boxes = Array.from(root.querySelectorAll<HTMLElement>('.mermaid-box[data-mermaid]'));
    if (boxes.length === 0) return;

    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: theme === 'dark' ? 'dark' : 'default',
          securityLevel: 'strict',
        });

        for (let i = 0; i < boxes.length; i++) {
          if (cancelled) return;
          const el = boxes[i];
          const encoded = el.getAttribute('data-mermaid');
          if (!encoded) continue;
          const definition = decodeURIComponent(encoded);
          const uniqueId = `mmd-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`;
          try {
            const { svg } = await mermaid.render(uniqueId, definition);
            if (!cancelled) {
              el.innerHTML = svg;
            }
          } catch {
            if (!cancelled) {
              el.innerHTML = `<pre class="text-xs opacity-70">Mermaid 语法解析失败</pre>`;
            }
          }
        }
      } catch {
        // ignore dynamic import errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [html, theme]);

  // Delegate code-copy buttons & image lightbox clicks
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const handleClick = async (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const copyBtn = target.closest<HTMLButtonElement>('[data-copy-code]');
      if (copyBtn) {
        const encoded = copyBtn.getAttribute('data-copy-code');
        if (encoded) {
          try {
            await navigator.clipboard.writeText(decodeURIComponent(encoded));
            const prev = copyBtn.textContent;
            copyBtn.textContent = '✓ Copied';
            setTimeout(() => {
              copyBtn.textContent = prev || 'Copy';
            }, 1600);
          } catch {
            // ignore
          }
        }
        return;
      }

      if (target.tagName === 'IMG') {
        const img = target as HTMLImageElement;
        if (img.src) setLightboxSrc(img.src);
      }
    };

    root.addEventListener('click', handleClick);
    return () => root.removeEventListener('click', handleClick);
  }, []);

  useEffect(() => {
    if (!lightboxSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSrc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxSrc]);

  return (
    <>
      <div
        ref={containerRef}
        className={`prose-craft ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {lightboxSrc ? (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center p-6 backdrop-blur-md"
          style={{ background: 'var(--modal-overlay)' }}
          onClick={() => setLightboxSrc(null)}
        >
          <button
            type="button"
            className="absolute top-6 right-6 w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
            style={{ background: 'var(--surface)', color: 'var(--fg)' }}
            onClick={() => setLightboxSrc(null)}
            aria-label="关闭大图预览"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="放大预览"
            className="max-w-[92vw] max-h-[88vh] rounded-2xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}
    </>
  );
}
