import React from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';

interface TimelineBarProps {
  time: number;
  duration: number;
  playing: boolean;
  speed: number;
  speeds?: number[];
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onSpeedChange: (speed: number) => void;
  onRestart?: () => void;
}

/**
 * Reusable precision playback scrubber for time-domain physics experiments
 * and exam finale problem animations (supports slow motion & exact seeking).
 */
export const TimelineBar: React.FC<TimelineBarProps> = ({
  time,
  duration,
  playing,
  speed,
  speeds = [0.1, 0.25, 1],
  onTogglePlay,
  onSeek,
  onSpeedChange,
  onRestart,
}) => {
  const formatSpeed = (s: number) => {
    if (s === 0.1) return '1/10';
    if (s === 0.25) return '1/4';
    if (s === 0.5) return '1/2';
    return `${s}×`;
  };

  return (
    <div className="liquid-glass flex max-w-[calc(100vw-24px)] flex-wrap items-center justify-center gap-2 rounded-[20px] px-3 py-2 sm:flex-nowrap sm:gap-3 sm:rounded-full sm:px-4">
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={playing ? '暂停' : '播放'}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white transition hover:bg-slate-800 cursor-pointer"
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
      </button>

      {onRestart && (
        <button
          type="button"
          onClick={onRestart}
          aria-label="重新播放"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-800 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      )}

      <span className="w-12 shrink-0 text-right text-[12px] font-medium text-slate-600 tabular-nums">
        {time.toFixed(2)} s
      </span>

      <input
        type="range"
        className="ios-slider w-28 sm:w-44 md:w-52"
        min={0}
        max={Math.max(duration, 0.01)}
        step={0.01}
        value={Math.min(time, duration)}
        onChange={(e) => onSeek(parseFloat(e.target.value))}
      />

      <div className="flex shrink-0 items-center gap-0.5 border-l border-slate-900/10 pl-2">
        {speeds.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onSpeedChange(s)}
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums transition cursor-pointer ${
              speed === s
                ? 'bg-slate-900 text-white'
                : 'text-slate-500 hover:bg-slate-900/[0.06] hover:text-slate-800'
            }`}
          >
            {formatSpeed(s)}
          </button>
        ))}
      </div>
    </div>
  );
};
