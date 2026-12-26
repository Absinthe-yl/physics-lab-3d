import React from 'react';
import { X } from 'lucide-react';
import { BulletBlockRampConfig } from '../types';

interface ParamsPopoverProps {
  config: BulletBlockRampConfig;
  onChange: (patch: Partial<BulletBlockRampConfig>) => void;
  onClose: () => void;
}

export const ParamsPopover: React.FC<ParamsPopoverProps> = ({
  config,
  onChange,
  onClose,
}) => {
  const isBullet = config.mode === 'bullet';

  return (
    <div className="liquid-glass-sheet pointer-events-auto w-full max-w-[336px] sm:w-[318px] rounded-[26px] p-4 sm:p-5 text-slate-900">
      <div className="mb-3.5 flex items-center justify-between">
        <span className="text-[15px] font-semibold tracking-tight">实验参数</span>
        <div className="flex items-center gap-2">
          {!isBullet && (
            <div className="flex rounded-full bg-slate-900/[0.06] p-0.5 text-[11px] font-medium">
              {([10, 9.8] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onChange({ gravity: g })}
                  className={`rounded-full px-2.5 py-0.5 tabular-nums transition cursor-pointer ${
                    config.gravity === g
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  g={g}
                </button>
              ))}
            </div>
          )}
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

      <div className="space-y-3.5 tabular-nums">
        {/* Mass m */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">
              {isBullet ? '子弹质量 m' : '滑块质量 m'}
            </span>
            <span className="font-semibold text-rose-700">
              {config.bulletMassKg.toFixed(2)} kg
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.1}
            max={1.0}
            step={0.05}
            value={config.bulletMassKg}
            onChange={(e) => onChange({ bulletMassKg: parseFloat(e.target.value) })}
          />
        </div>

        {/* Mass M */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="font-medium text-slate-700">
              {isBullet ? '木块质量 M' : '曲面槽质量 M'}
            </span>
            <span className="font-semibold text-blue-700">
              {config.blockMassKg.toFixed(2)} kg
            </span>
          </div>
          <input
            type="range"
            className="ios-slider w-full"
            min={0.4}
            max={2.0}
            step={0.1}
            value={config.blockMassKg}
            onChange={(e) => onChange({ blockMassKg: parseFloat(e.target.value) })}
          />
        </div>

        {/* Initial Velocity v0 */}
        {isBullet ? (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">子弹初速度 v₀</span>
                <span className="font-semibold text-slate-900">
                  {config.bulletV0.toFixed(1)} m/s
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={5}
                max={16}
                step={0.5}
                value={config.bulletV0}
                onChange={(e) => onChange({ bulletV0: parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">木块长度 d</span>
                <span className="font-semibold text-slate-900">
                  {config.blockLengthM.toFixed(2)} m
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.3}
                max={1.0}
                step={0.05}
                value={config.blockLengthM}
                onChange={(e) => onChange({ blockLengthM: parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">恒定阻力 f</span>
                <span className="font-semibold text-amber-700">
                  {config.frictionN.toFixed(0)} N
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={8}
                max={28}
                step={1}
                value={config.frictionN}
                onChange={(e) => onChange({ frictionN: parseFloat(e.target.value) })}
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">滑块初速度 v₀</span>
                <span className="font-semibold text-slate-900">
                  {config.rampV0.toFixed(1)} m/s
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={2.0}
                max={5.6}
                step={0.2}
                value={config.rampV0}
                onChange={(e) => onChange({ rampV0: parseFloat(e.target.value) })}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-slate-700">四分之一圆弧半径 R</span>
                <span className="font-semibold text-emerald-700">
                  {config.rampRadiusM.toFixed(2)} m
                </span>
              </div>
              <input
                type="range"
                className="ios-slider w-full"
                min={0.5}
                max={1.1}
                step={0.05}
                value={config.rampRadiusM}
                onChange={(e) => onChange({ rampRadiusM: parseFloat(e.target.value) })}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
