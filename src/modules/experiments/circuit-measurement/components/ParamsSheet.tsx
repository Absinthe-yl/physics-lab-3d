import React from 'react';
import { X } from 'lucide-react';
import { CircuitMeasurementConfig, CircuitMeasurementTelemetry } from '../types';

interface ParamsSheetProps {
  config: CircuitMeasurementConfig;
  telemetry: CircuitMeasurementTelemetry;
  onChange: (patch: Partial<CircuitMeasurementConfig>) => void;
  onClose: () => void;
}

export const ParamsSheet: React.FC<ParamsSheetProps> = ({
  config,
  telemetry,
  onChange,
  onClose,
}) => {
  const isRes = config.mode === 'resistance';

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[340px] sm:w-[324px] max-h-[calc(100dvh-110px)] flex-col overflow-y-auto rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[15px] font-semibold tracking-tight text-slate-900">
          电路参数
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-3.5">
        {isRes ? (
          <>
            {/* R_x */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">
                  待测电阻 R<sub>x</sub>
                </span>
                <span className="font-semibold text-amber-700 tabular-nums">
                  {config.rxOhm.toFixed(0)} Ω
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={5}
                max={1000}
                step={5}
                value={config.rxOhm}
                onChange={(e) => onChange({ rxOhm: parseFloat(e.target.value) })}
              />
            </div>

            {/* R_A */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">
                  电流表内阻 R<sub>A</sub>
                </span>
                <span className="font-semibold text-rose-600 tabular-nums">
                  {config.resRaOhm.toFixed(1)} Ω
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.5}
                max={20}
                step={0.5}
                value={config.resRaOhm}
                onChange={(e) => onChange({ resRaOhm: parseFloat(e.target.value) })}
              />
            </div>

            {/* R_V */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">
                  电压表内阻 R<sub>V</sub>
                </span>
                <span className="font-semibold text-blue-700 tabular-nums">
                  {config.resRvOhm.toFixed(0)} Ω
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={500}
                max={20000}
                step={500}
                value={config.resRvOhm}
                onChange={(e) => onChange({ resRvOhm: parseFloat(e.target.value) })}
              />
            </div>
          </>
        ) : (
          <>
            {/* E */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">电源电动势 E</span>
                <span className="font-semibold text-slate-800 tabular-nums">
                  {config.emfTrueV.toFixed(1)} V
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={1.5}
                max={6.0}
                step={0.1}
                value={config.emfTrueV}
                onChange={(e) => onChange({ emfTrueV: parseFloat(e.target.value) })}
              />
            </div>

            {/* r */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">电源内阻 r</span>
                <span className="font-semibold text-amber-700 tabular-nums">
                  {config.rTrueOhm.toFixed(1)} Ω
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.5}
                max={5.0}
                step={0.1}
                value={config.rTrueOhm}
                onChange={(e) => onChange({ rTrueOhm: parseFloat(e.target.value) })}
              />
            </div>

            {/* R_A */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">
                  电流表内阻 R<sub>A</sub>
                </span>
                <span className="font-semibold text-rose-600 tabular-nums">
                  {config.emfRaOhm.toFixed(1)} Ω
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.1}
                max={3.0}
                step={0.1}
                value={config.emfRaOhm}
                onChange={(e) => onChange({ emfRaOhm: parseFloat(e.target.value) })}
              />
            </div>

            {/* R_V */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">
                  电压表内阻 R<sub>V</sub>
                </span>
                <span className="font-semibold text-blue-700 tabular-nums">
                  {config.emfRvOhm.toFixed(0)} Ω
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={5}
                max={100}
                step={1}
                value={config.emfRvOhm}
                onChange={(e) => onChange({ emfRvOhm: parseFloat(e.target.value) })}
              />
            </div>
          </>
        )}

        {/* Shared Sliding Rheostat Wiper Position */}
        <div className="border-t border-slate-900/[0.08] pt-3">
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">滑片位置 P</span>
            <span className="font-semibold text-blue-700 tabular-nums">
              {Math.round(config.wiperPos * 100)}% ({telemetry.rRheostatOhm.toFixed(1)} Ω)
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.1}
            max={1.0}
            step={0.01}
            value={config.wiperPos}
            onChange={(e) => onChange({ wiperPos: parseFloat(e.target.value) })}
          />
        </div>

        {/* Flowing Current Beads Toggle */}
        <div className="flex items-center justify-between border-t border-slate-900/[0.08] pt-3 text-[12px]">
          <span className="font-medium text-slate-700">电流方向粒子</span>
          <button
            type="button"
            onClick={() => onChange({ showCurrentBeads: !config.showCurrentBeads })}
            className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
              config.showCurrentBeads
                ? 'bg-slate-900 text-white'
                : 'bg-slate-900/[0.06] text-slate-600'
            }`}
          >
            {config.showCurrentBeads ? '显示中' : '已隐藏'}
          </button>
        </div>
      </div>
    </div>
  );
};
