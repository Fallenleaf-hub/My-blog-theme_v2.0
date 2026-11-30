import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme';

export function ThemeSwitch() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? '切换到浅色模式' : '切换到暗黑模式'}
      title={isDark ? '切换到浅色模式' : '切换到暗黑模式'}
      className="relative inline-flex items-center w-14 h-8 p-1 rounded-full border transition-colors cursor-pointer shrink-0"
      style={{
        background: 'var(--card-bg-subtle)',
        borderColor: 'var(--card-border)',
      }}
    >
      <span
        className="w-6 h-6 rounded-full flex items-center justify-center shadow-sm transition-transform duration-200"
        style={{
          background: 'var(--surface)',
          color: isDark ? '#ffd60a' : '#f59e0b',
          transform: isDark ? 'translateX(24px)' : 'translateX(0px)',
        }}
      >
        {isDark ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
      </span>
    </button>
  );
}
