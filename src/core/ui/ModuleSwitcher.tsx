import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, FlaskConical, GraduationCap } from 'lucide-react';
import { PhysicsModuleDefinition } from '../types';

interface ModuleSwitcherProps {
  modules: PhysicsModuleDefinition[];
  activeId: string;
  onSelect: (id: string) => void;
}

/**
 * Minimal top-center exhibit selector that stays unobtrusive with 1 module
 * and scales cleanly across classic experiments and exam finale problem animations.
 */
export const ModuleSwitcher: React.FC<ModuleSwitcherProps> = ({
  modules,
  activeId,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = modules.find((m) => m.id === activeId) ?? modules[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const experiments = modules.filter((m) => m.category === 'experiment');
  const exams = modules.filter((m) => m.category === 'exam');

  return (
    <div
      ref={rootRef}
      className="pointer-events-auto fixed left-1/2 top-5 z-30 -translate-x-1/2"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full border border-slate-200/85 bg-white/88 px-4 py-1.5 text-[13px] font-semibold text-slate-800 shadow-[0_6px_24px_rgba(15,23,42,0.06)] backdrop-blur-xl transition hover:bg-white cursor-pointer"
      >
        <span
          className={`h-2 w-2 rounded-full ${
            current.category === 'exam' ? 'bg-blue-600' : 'bg-rose-700'
          }`}
        />
        <span>{current.title}</span>
        {current.tag && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
            {current.tag}
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="mt-2 w-[264px] rounded-2xl border border-slate-200/85 bg-white/95 p-2 shadow-[0_14px_40px_rgba(15,23,42,0.12)] backdrop-blur-xl">
          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <FlaskConical className="h-3.5 w-3.5" />
            经典实验
          </div>
          <div className="space-y-0.5">
            {experiments.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSelect(m.id);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] transition cursor-pointer ${
                  m.id === activeId
                    ? 'bg-rose-50 font-semibold text-rose-700'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{m.title}</span>
                {m.tag && (
                  <span className="text-[11px] font-normal text-slate-400">
                    {m.tag}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="my-1.5 border-t border-slate-100" />

          <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <GraduationCap className="h-3.5 w-3.5" />
            试卷压轴建模
          </div>
          {exams.length === 0 ? (
            <div className="px-3 py-2 text-[12px] text-slate-400">
              待添加压轴题动画
            </div>
          ) : (
            <div className="space-y-0.5">
              {exams.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelect(m.id);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] transition cursor-pointer ${
                    m.id === activeId
                      ? 'bg-blue-50 font-semibold text-blue-700'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{m.title}</span>
                  {m.tag && (
                    <span className="text-[11px] font-normal text-slate-400">
                      {m.tag}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
