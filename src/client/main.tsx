import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import { RouterProvider, useRouter } from './lib/router';
import { ThemeProvider } from './lib/theme';
import { ToastProvider } from './lib/toast';
import { HomePage } from './features/home/HomePage';

// Code-split heavy article markdown/mermaid & admin studio bundles away from homepage
const ArticlePage = lazy(() =>
  import('./features/article/ArticlePage').then((m) => ({ default: m.ArticlePage }))
);
const LoginPage = lazy(() =>
  import('./features/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const AdminPage = lazy(() =>
  import('./features/admin/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const EditorPage = lazy(() =>
  import('./features/editor/EditorPage').then((m) => ({ default: m.EditorPage }))
);

function PageFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: 'var(--muted)' }}>
      Loading...
    </div>
  );
}

function AppRoutes() {
  const { pathname } = useRouter();
  const normalized = pathname.replace(/\/+$/, '') || '/';

  if (normalized === '/') {
    return <HomePage />;
  }

  if (normalized === '/login') {
    return (
      <Suspense fallback={<PageFallback />}>
        <LoginPage />
      </Suspense>
    );
  }

  if (normalized === '/admin') {
    return (
      <Suspense fallback={<PageFallback />}>
        <AdminPage />
      </Suspense>
    );
  }

  if (normalized === '/admin/edit') {
    return (
      <Suspense fallback={<PageFallback />}>
        <EditorPage />
      </Suspense>
    );
  }

  const editMatch = normalized.match(/^\/admin\/edit\/([^/]+)$/);
  if (editMatch) {
    return (
      <Suspense fallback={<PageFallback />}>
        <EditorPage articleId={decodeURIComponent(editMatch[1])} />
      </Suspense>
    );
  }

  const articleMatch = normalized.match(/^\/article\/([^/]+)$/);
  if (articleMatch) {
    return (
      <Suspense fallback={<PageFallback />}>
        <ArticlePage slug={decodeURIComponent(articleMatch[1])} />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-4xl font-bold">404</h1>
      <p className="text-sm" style={{ color: 'var(--muted)' }}>
        页面未找到
      </p>
      <a href="/" className="apple-btn-primary px-5 py-2 text-sm">
        返回首页
      </a>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <RouterProvider>
          <AppRoutes />
        </RouterProvider>
      </ToastProvider>
    </ThemeProvider>
  </React.StrictMode>
);
