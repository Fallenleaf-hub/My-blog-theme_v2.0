import { useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Lock } from 'lucide-react';
import { ThemeSwitch } from '../../components/ThemeSwitch';
import { apiFetch } from '../../lib/api';
import { Link, useRouter } from '../../lib/router';

export function LoginPage() {
  const { navigate } = useRouter();
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setLoading(true);
    setError('');
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ password, remember }),
      });
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : '密码错误，请重试');
      setShake(true);
      setTimeout(() => setShake(false), 400);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-6">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium px-3.5 py-1.5 rounded-full border"
          style={{
            background: 'var(--card-bg)',
            borderColor: 'var(--card-border)',
            color: 'var(--fg-2)',
          }}
        >
          <ArrowLeft className="w-4 h-4" /> 返回博客首页
        </Link>
        <ThemeSwitch />
      </div>

      <div className="flex-1 flex items-center justify-center py-12">
        <div
          className={`bento-card w-full max-w-[400px] p-8 sm:p-10 space-y-6 ${
            shake ? 'animate-shake' : ''
          }`}
        >
          <div className="text-center space-y-2.5">
            <div
              className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center shadow-sm"
              style={{ background: 'var(--fg)', color: 'var(--bg)' }}
            >
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Bento Studio</h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              请输入管理员安全口令进入博客控制面板
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="管理员访问密钥"
                autoFocus
                className="apple-input w-full pl-4 pr-11 py-3 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer opacity-60 hover:opacity-100"
                style={{ color: 'var(--fg)' }}
                aria-label={showPwd ? '隐藏密码' : '显示密码'}
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {error ? (
              <p className="text-xs font-medium px-1" style={{ color: 'var(--danger)' }}>
                {error}
              </p>
            ) : null}

            <label className="flex items-center gap-2 text-xs cursor-pointer select-none" style={{ color: 'var(--muted)' }}>
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="rounded accent-[var(--accent)]"
              />
              <span>保持 30 天免登录（不勾选则保持 7 天）</span>
            </label>

            <button
              type="submit"
              disabled={loading || !password.trim()}
              className="apple-btn-primary w-full py-3 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{loading ? '正在验证...' : '进入控制台'}</span>
              {!loading ? <ArrowRight className="w-4 h-4" /> : null}
            </button>
          </form>
        </div>
      </div>

      <div className="text-center text-xs" style={{ color: 'var(--muted)' }}>
        Protected by HMAC-SHA256 HttpOnly Session &amp; IP Rate Limiter
      </div>
    </div>
  );
}
