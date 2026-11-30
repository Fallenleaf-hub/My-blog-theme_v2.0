import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js';
import katex from 'katex';
import 'katex/dist/katex.min.css';

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface RenderedMarkdown {
  html: string;
  headings: TocHeading[];
}

function slugifyHeading(text: string, used: Map<string, number>): string {
  const base = text
    .toLowerCase()
    .replace(/<[^>]*>/g, '')
    .replace(/[^\w\u4e00-\u9fa5\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-') || 'section';

  const count = used.get(base) || 0;
  used.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

function escapeAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Extract math expressions before Markdown parsing so underscores/backslashes are preserved,
 * while leaving fenced code blocks and inline code untouched.
 */
function preprocessMath(markdown: string): { text: string; slots: Map<string, string> } {
  const slots = new Map<string, string>();
  let idx = 0;

  // Temporarily protect fenced & inline code
  const codeSlots = new Map<string, string>();
  let codeIdx = 0;
  let working = markdown.replace(/```[\s\S]*?```|`[^`\n]+`/g, (match) => {
    const token = `@@CODE_SLOT_${codeIdx++}@@`;
    codeSlots.set(token, match);
    return token;
  });

  // Block math $$ ... $$
  working = working.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr: string) => {
    const token = `@@MATH_SLOT_${idx++}@@`;
    try {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: true,
        throwOnError: false,
      });
      slots.set(token, `<div class="katex-block">${rendered}</div>`);
    } catch {
      slots.set(token, `<pre>${escapeAttr(expr)}</pre>`);
    }
    return token;
  });

  // Inline math $ ... $
  working = working.replace(/(^|[^\\$])\$([^\n$]+?)\$/g, (_m, prefix: string, expr: string) => {
    // Skip currency-like patterns such as "$100"
    if (/^\s*\d+(\.\d+)?\s*$/.test(expr)) return `${prefix}$${expr}$`;
    const token = `@@MATH_SLOT_${idx++}@@`;
    try {
      const rendered = katex.renderToString(expr.trim(), {
        displayMode: false,
        throwOnError: false,
      });
      slots.set(token, rendered);
    } catch {
      slots.set(token, `<code>${escapeAttr(expr)}</code>`);
    }
    return `${prefix}${token}`;
  });

  // Restore protected code blocks
  for (const [token, original] of codeSlots.entries()) {
    working = working.replace(token, () => original);
  }

  return { text: working, slots };
}

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const headings: TocHeading[] = [];
  const usedIds = new Map<string, number>();

  const { text: mathPrepared, slots: mathSlots } = preprocessMath(markdown || '');

  const instance = new Marked({
    gfm: true,
    breaks: false,
  });

  instance.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        const plain = inner.replace(/<[^>]*>/g, '').trim();
        const id = slugifyHeading(plain, usedIds);
        if (depth === 2 || depth === 3) {
          headings.push({ id, text: plain, level: depth });
        }
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
      },
      code({ text, lang }) {
        const language = (lang || '').trim().toLowerCase();
        if (language === 'mermaid') {
          const encoded = encodeURIComponent(text);
          return `<div class="mermaid-box" data-mermaid="${escapeAttr(encoded)}"><pre class="text-xs opacity-60">正在渲染 Mermaid 图表...</pre></div>\n`;
        }

        let highlighted = '';
        let displayLang = language || 'text';
        try {
          if (language && hljs.getLanguage(language)) {
            highlighted = hljs.highlight(text, { language }).value;
          } else {
            const auto = hljs.highlightAuto(text);
            highlighted = auto.value;
            if (!language && auto.language) displayLang = auto.language;
          }
        } catch {
          highlighted = escapeAttr(text);
        }

        const encodedCopy = encodeURIComponent(text);
        return `
<div class="code-block-wrap">
  <div class="code-block-header">
    <div class="code-dots">
      <span class="code-dot" style="background:#ff5f56"></span>
      <span class="code-dot" style="background:#ffbd2e"></span>
      <span class="code-dot" style="background:#27c93f"></span>
      <span style="margin-left:8px;text-transform:uppercase;letter-spacing:0.04em">${escapeAttr(displayLang)}</span>
    </div>
    <button type="button" class="code-copy-btn" data-copy-code="${escapeAttr(encodedCopy)}">Copy</button>
  </div>
  <pre><code class="hljs language-${escapeAttr(displayLang)}">${highlighted}</code></pre>
</div>\n`;
      },
    },
  });

  let rawHtml = instance.parse(mathPrepared) as string;

  // Restore KaTeX HTML slots
  for (const [token, katexHtml] of mathSlots.entries()) {
    rawHtml = rawHtml.replace(token, () => katexHtml);
  }

  const sanitized = DOMPurify.sanitize(rawHtml, {
    ADD_ATTR: ['data-copy-code', 'data-mermaid', 'target', 'rel', 'style', 'aria-hidden'],
    ADD_TAGS: [
      'semantics',
      'annotation',
      'mrow',
      'mi',
      'mo',
      'mn',
      'msup',
      'msub',
      'msubsup',
      'mfrac',
      'msqrt',
      'mroot',
      'mtable',
      'mtr',
      'mtd',
      'mspace',
      'mtext',
      'munder',
      'mover',
      'munderover',
      'svg',
      'path',
      'line',
    ],
  });

  return { html: sanitized, headings };
}
