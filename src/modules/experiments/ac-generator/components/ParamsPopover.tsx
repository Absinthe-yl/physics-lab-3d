import React from 'react';
import { X } from 'lucide-react';
import { AcGeneratorConfig } from '../types';

interface ParamsPopoverProps {
  config: AcGeneratorConfig;
  onChange: (patch: Partial<AcGeneratorConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const omegaPiMultiple = config.omega / Math.PI;

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[316px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">发电机参数</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3.5 tabular-nums">
        {/* Angular velocity ω */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">角速度 ω</span>
            <span className="font-semibold text-slate-900">
              {omegaPiMultiple.toFixed(2)}π rad/s ({(omegaPiMultiple / 2).toFixed(2)} Hz)
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.5}
            max={4.0}
            step={0.25}
            value={Number(omegaPiMultiple.toFixed(2))}
            onChange={(e) => onChange({ omega: parseFloat(e.target.value) * Math.PI })}
          />
        </div>

        {/* Magnetic field B */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">磁感应强度 B</span>
            <span className="font-semibold text-sky-700">{config.fieldB.toFixed(2)} T</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.1}
            max={1.0}
            step={0.05}
            value={config.fieldB}
            onChange={(e) => onChange({ fieldB: parseFloat(e.target.value) })}
          />
        </div>

        {/* Coil turns N */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">线圈匝数 N</span>
            <span className="font-semibold text-amber-700">{config.turnsN} 匝</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={10}
            max={100}
            step={5}
            value={config.turnsN}
            onChange={(e) => onChange({ turnsN: parseInt(e.target.value, 10) })}
          />
        </div>

        {/* Total resistance R */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">总电阻 R</span>
            <span className="font-semibold text-slate-700">{config.resistanceR.toFixed(1)} Ω</span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={1.0}
            max={5.0}
            step={0.5}
            value={config.resistanceR}
            onChange={(e) => onChange({ resistanceR: parseFloat(e.target.value) })}
          />
        </div>
      </div>
    </div>
  );
};
