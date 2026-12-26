import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, RefreshCw, X } from 'lucide-react';
import { PHYSICS_MODULES } from './modules/registry';
import { DownloadPage } from './pages/DownloadPage';
import { HomePage } from './pages/HomePage';
import { trackAnalyticsEvent } from './core/analytics';
import {
  applyOtaBundleNow,
  type ReadyOtaBundle,
  subscribeNativeLifecycle,
} from './core/native/capacitorBridge';

const DOWNLOAD_ROUTE_ID = '__download__';

function getRouteFromHash(): string | null {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return null;
  if (raw === 'download') return DOWNLOAD_ROUTE_ID;
  const matched = PHYSICS_MODULES.find((m) => m.id === raw);
  return matched ? matched.id : null;
}

export const App: React.FC = () => {
  const [activeId, setActiveId] = useState<string | null>(() => getRouteFromHash());
  const [focusMode, setFocusMode] = useState(false);
  const [pendingUpdate, setPendingUpdate] = useState<ReadyOtaBundle | null>(null);
  const [exitHintVisible, setExitHintVisible] = useState(false);
  const activeIdRef = useRef<string | null>(activeId);
  const exitHintTimerRef = useRef<number | null>(null);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    const onHashChange = () => {
      const next = getRouteFromHash();
      setActiveId(next);
      if (!next) setFocusMode(false);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const isDownloadPage = activeId === DOWNLOAD_ROUTE_ID;

  const currentModule =
    activeId && !isDownloadPage
      ? PHYSICS_MODULES.find((m) => m.id === activeId) ?? null
      : null;

  useEffect(() => {
    document.title = isDownloadPage
      ? '下载安卓版 - Sinth物理3D实验室'
      : currentModule
        ? `${currentModule.title} - 高中物理 3D 实验室`
        : '高中物理 3D 实验室';
  }, [currentModule, isDownloadPage]);

  const handleOpenModule = useCallback((id: string) => {
    const module = PHYSICS_MODULES.find((item) => item.id === id);
    if (module) {
      trackAnalyticsEvent('module_open', {
        module_id: module.id,
        category: module.category,
        subject: module.subject,
      });
    }

    setFocusMode(false);
    if (window.location.hash !== `#/${id}`) {
      window.location.hash = `#/${id}`;
    } else {
      setActiveId(id);
    }
  }, []);

  const handleGoHome = useCallback(() => {
    setFocusMode(false);
    if (window.location.hash && window.location.hash !== '#/') {
      window.location.hash = '#/';
    } else {
      setActiveId(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeNativeLifecycle({
      isInModule: () => activeIdRef.current !== null,
      onGoHome: handleGoHome,
      onExitHint: () => {
        setExitHintVisible(true);
        if (exitHintTimerRef.current !== null) {
          window.clearTimeout(exitHintTimerRef.current);
        }
        exitHintTimerRef.current = window.setTimeout(() => {
          setExitHintVisible(false);
        }, 1800);
      },
      onUpdateReady: (bundle) => {
        setPendingUpdate(bundle);
      },
    });

    return () => {
      unsubscribe();
      if (exitHintTimerRef.current !== null) {
        window.clearTimeout(exitHintTimerRef.current);
      }
    };
  }, [handleGoHome]);

  const nativeOverlays = (
    <>
      {pendingUpdate && (
        <div
          style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
          className="liquid-glass fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full px-3.5 py-2 text-[13px] text-slate-800 shadow-lg"
        >
          <span className="whitespace-nowrap font-medium">新实验已就绪</span>
          <button
            type="button"
            onClick={() => {
              void applyOtaBundleNow(pendingUpdate.id);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 text-[12px] font-medium text-white transition active:scale-95 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            刷新
          </button>
          <button
            type="button"
            aria-label="稍后更新"
            onClick={() => setPendingUpdate(null)}
            className="flex h-6 w-6 items-center justify-center rounded-full text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {exitHintVisible && (
        <div
          style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
          className="liquid-glass fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-1.5 text-[12px] font-medium text-slate-700"
        >
          再按一次退出
        </div>
      )}
    </>
  );

  if (isDownloadPage) {
    return (
      <>
        <DownloadPage onBackHome={handleGoHome} />
        {nativeOverlays}
      </>
    );
  }

  if (!currentModule) {
    return (
      <>
        <HomePage
          modules={PHYSICS_MODULES}
          onOpenModule={handleOpenModule}
        />
        {nativeOverlays}
      </>
    );
  }

  const ActiveComponent = currentModule.component;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5]">
      <button
        type="button"
        onClick={handleGoHome}
        aria-label="返回主页"
        title="返回主页"
        style={{ marginTop: 'env(safe-area-inset-top)' }}
        className="liquid-glass fixed left-3 top-3 z-30 flex h-9 w-9 items-center justify-center rounded-full text-slate-700 transition-all duration-200 hover:text-slate-950 active:scale-95 cursor-pointer sm:left-6 sm:top-5 sm:h-10 sm:w-auto sm:gap-1 sm:pl-3 sm:pr-4 sm:text-[13px] sm:font-medium"
      >
        <ChevronLeft className="h-4 w-4 text-slate-600 sm:text-slate-500" />
        <span className="hidden sm:inline">主页</span>
      </button>

      <ActiveComponent
        key={currentModule.id}
        focusMode={focusMode}
        onToggleFocus={() => setFocusMode((v) => !v)}
      />
      {nativeOverlays}
    </div>
  );
};

export default App;
