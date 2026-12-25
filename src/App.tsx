import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { PHYSICS_MODULES } from './modules/registry';
import { HomePage } from './pages/HomePage';
import { trackAnalyticsEvent } from './core/analytics';

function getModuleIdFromHash(): string | null {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return null;
  const matched = PHYSICS_MODULES.find((m) => m.id === raw);
  return matched ? matched.id : null;
}

export const App: React.FC = () => {
  const [activeId, setActiveId] = useState<string | null>(() => getModuleIdFromHash());
  const [focusMode, setFocusMode] = useState(false);

  useEffect(() => {
    const onHashChange = () => {
      const next = getModuleIdFromHash();
      setActiveId(next);
      if (!next) setFocusMode(false);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const currentModule = activeId
    ? PHYSICS_MODULES.find((m) => m.id === activeId) ?? null
    : null;

  useEffect(() => {
    document.title = currentModule
      ? `${currentModule.title} - 高中物理 3D 实验室`
      : '高中物理 3D 实验室';
  }, [currentModule]);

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

  if (!currentModule) {
    return (
      <HomePage
        modules={PHYSICS_MODULES}
        onOpenModule={handleOpenModule}
      />
    );
  }

  const ActiveComponent = currentModule.component;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#eff1f5]">
      {!focusMode && (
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
      )}

      <ActiveComponent
        key={currentModule.id}
        focusMode={focusMode}
        onToggleFocus={() => setFocusMode((v) => !v)}
      />
    </div>
  );
};

export default App;
