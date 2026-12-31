import React from 'react';
import { BungeeConfig, BungeeGraphTab, BungeeTelemetry } from '../types';
import { BungeeGraphSvg } from './BungeeGraphSvg';

interface MiniFourGraphCardProps {
  activeTab: BungeeGraphTab;
  onSelectTab: (tab: BungeeGraphTab) => void;
  config: BungeeConfig;
  telemetry: BungeeTelemetry;
  onScrubDepth: (xM: number) => void;
}

const TABS: { id: BungeeGraphTab; label: string }[] = [
  { id: 'a', label: 'a-x' },
  { id: 'Ek', label: 'Ek-x' },
  { id: 'Ep', label: 'Ep-x' },
  { id: 'E', label: 'E-x' },
];

export const MiniFourGraphCard: React.FC<MiniFourGraphCardProps> = ({
  activeTab,
  onSelectTab,
  config,
  telemetry,
  onScrubDepth,
}) => {
  const liveReadout =
    activeTab === 'a'
      ? `|a| ${telemetry.aMag.toFixed(1)} m/s²`
      : activeTab === 'Ek'
        ? `Ek ${telemetry.ek.toFixed(1)} J`
        : activeTab === 'Ep'
          ? `Ep ${telemetry.ep.toFixed(1)} J`
          : `E ${telemetry.eTotal.toFixed(1)} J`;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-[256px] rounded-[20px] px-3 py-2.5 text-slate-900 select-none">
      {/* 4-Graph Tab Switcher */}
      <div className="mb-1.5 grid grid-cols-4 gap-0.5 rounded-full bg-slate-900/[0.06] p-0.5">
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTab(t.id)}
              className={`rounded-full py-1 text-[10.5px] font-semibold transition cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Scrubbable Graph */}
      <BungeeGraphSvg
        tab={activeTab}
        config={config}
        telemetry={telemetry}
        compact
        onScrubDepth={onScrubDepth}
      />

      {/* Compact Live Footer */}
      <div className="mt-1 flex items-center justify-between text-[10.5px] font-medium tabular-nums">
        <span className="text-slate-600">x {telemetry.x.toFixed(2)} m</span>
        <span className="font-semibold text-slate-900">{liveReadout}</span>
      </div>
    </div>
  );
};
