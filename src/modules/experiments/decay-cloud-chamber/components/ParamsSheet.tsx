import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import { SegmentedControl } from '../../../../core/ui/SegmentedControl';
import { CloudChamberParams, ScaleMode } from '../types';

interface ParamsSheetProps {
  params: CloudChamberParams;
  onChange: (patch: Partial<CloudChamberParams>) => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  params,
  onChange,
  onResetDefaults,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[348px] sm:w-[324px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <div className="text-[15px] font-semibold tracking-tight text-slate-900">
          实验参数
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onResetDefaults}
            title="恢复默认参数"
            className="flex h-7 items-center gap-1 rounded-full bg-slate-900/[0.05] px-2.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-900/[0.1] hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            默认
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {/* Visual Scale Mode */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px] font-medium text-slate-700">
            <span>半径显示比例</span>
            <span className="text-[11px] text-slate-400">
              {params.scaleMode === 'schematic' ? '突出双圆对比' : '严格按比绘制'}
            </span>
          </div>
          <div className="w-full [&>div]:w-full">
            <SegmentedControl<ScaleMode>
              options={[
                { value: 'schematic', label: '教学放大比例' },
                { value: 'linear', label: '线性比例 Z₁/Z₂' },
              ]}
              value={params.scaleMode}
              onChange={(scaleMode) => onChange({ scaleMode })}
            />
          </div>
        </div>

        {/* Custom Charge Ratio Z1 / Z2 (2..12) */}
        <div className={params.scaleMode === 'schematic' ? 'opacity-65' : ''}>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">子核电荷比 Z₁ / Z₂</span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {params.customChargeRatio} : 1
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={2}
            max={12}
            step={1}
            value={params.customChargeRatio}
            onChange={(e) =>
              onChange({
                scaleMode: 'linear',
                customChargeRatio: parseInt(e.target.value, 10),
              })
            }
          />
          <div className="mt-1 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>2 : 1</span>
            <span>6 : 1</span>
            <span>12 : 1</span>
          </div>
        </div>

        {/* Magnetic Field Strength B */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">磁感应强度 B</span>
            <span className="font-semibold text-sky-700 tabular-nums">
              {params.bField.toFixed(2)} B₀
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.75}
            max={1.8}
            step={0.05}
            value={params.bField}
            onChange={(e) => onChange({ bField: parseFloat(e.target.value) })}
          />
          <div className="mt-1 flex justify-between text-[10.5px] text-slate-400 tabular-nums">
            <span>0.75 B₀（大圆）</span>
            <span>1.80 B₀（小圆）</span>
          </div>
        </div>
      </div>
    </div>
  );
};
