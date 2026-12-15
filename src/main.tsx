import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { BootSplash } from '@/components/common/BootSplash';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { AuthProvider } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ToastProvider } from '@/contexts/ToastContext';
import './index.css';

// تسجيل Service Worker (PWA) — تحديث تلقائي في الخلفية
registerSW({ immediate: true });

// صفحة بيضاء بعد النشر: لو فشل تحميل جزء من التطبيق (chunk) لأن المتصفح لسه شايل نسخة قديمة،
// نعمل تحديث كامل مرة واحدة بدل ما تفضل الصفحة فاضية. الحاجز الزمني يمنع أي تكرار لا نهائي.
const RELOAD_AT_KEY = 'app:last-chunk-reload';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const last = Number(sessionStorage.getItem(RELOAD_AT_KEY) ?? 0);
  if (Date.now() - last < 10_000) return;
  sessionStorage.setItem(RELOAD_AT_KEY, String(Date.now()));
  window.location.reload();
});

const container = document.getElementById('root');
if (!container) throw new Error('لم يتم العثور على عنصر #root');

createRoot(container).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              {/* أي تعليق (suspense) في أول تحميل بيعرض شاشة التحميل بدل صفحة فاضية */}
              <Suspense fallback={<BootSplash />}>
                <App />
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>,
);
