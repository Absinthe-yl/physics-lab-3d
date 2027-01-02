import React, { useState } from 'react';
import { ChevronUp, CircuitBoard } from 'lucide-react';

interface CircuitSchematicCardProps {
  /** Short title shown in the top-left header, e.g. '电路原理图' */
  title?: string;
  /** Live topology subtitle, e.g. '伏安法(外接)' or '充电回路 (S接1)' */
  subtitle?: string;
  /** When true, renders without fixed positioning so it can stack cleanly with another left-side card */
  inline?: boolean;
  /** Crisp textbook line-art SVG content (recommended viewBox="0 0 220 132") */
  children: React.ReactNode;
}

/**
 * Collapsible iOS 26 liquid-glass 2D textbook circuit schematic card.
 * Pinned cleanly at top-left right below the `< 主页` button so high-school
 * students can map the 3D lab bench directly to the textbook circuit diagram.
 */
export const CircuitSchematicCard: React.FC<CircuitSchematicCardProps> = ({
  title = '电路原理图',
  subtitle,
  inline = false,
  children,
}) => {
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  return (
    <div
      className={
        inline
          ? 'pointer-events-none'
          : 'pointer-events-none fixed left-3 sm:left-6 top-[58px] sm:top-[68px] z-20'
      }
      style={inline ? undefined : { paddingTop: 'env(safe-area-inset-top)' }}
    >
      {!expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="liquid-glass pointer-events-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-slate-700 transition hover:text-slate-950 active:scale-95 cursor-pointer"
        >
          <CircuitBoard className="h-3.5 w-3.5 text-blue-600" />
          <span>{title}</span>
        </button>
      ) : (
        <div className="liquid-glass pointer-events-auto w-[216px] sm:w-[232px] overflow-hidden rounded-[22px] p-3 text-slate-900 transition-all">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[12px] font-semibold tracking-tight text-slate-900">
                <CircuitBoard className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                <span className="truncate">{title}</span>
              </div>
              {subtitle && (
                <div className="mt-0.5 truncate text-[10.5px] font-medium text-slate-500">
                  {subtitle}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              title="收起电路图"
              aria-label="收起电路图"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-900 cursor-pointer"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="rounded-[15px] bg-white/78 p-1.5 ring-1 ring-white/85">
            {children}
          </div>
        </div>
      )}
    </div>
  );
};
