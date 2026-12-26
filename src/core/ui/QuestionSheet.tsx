import React from 'react';
import { X } from 'lucide-react';

export interface ExamQuestionContent {
  /** Full official paper name + question number */
  paperTitle: string;
  /** Problem stem paragraphs (plain natural high-school physics notation) */
  stem: string[];
  /** Numbered sub-questions, e.g. '(1) 求粒子射入磁场的速度大小 v₁ ...' */
  subQuestions: string[];
}

interface QuestionSheetProps {
  question: ExamQuestionContent;
  onClose: () => void;
}

/**
 * Reusable iOS 26 liquid-glass popover for displaying the verbatim original
 * exam problem statement on all `category: 'exam'` modules.
 */
export const QuestionSheet: React.FC<QuestionSheetProps> = ({
  question,
  onClose,
}) => {
  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[388px] sm:w-[376px] max-h-[calc(100dvh-116px)] flex-col overflow-hidden rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900 select-text">
      {/* Header */}
      <div className="mb-3 flex shrink-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">
            原题
          </div>
          <div className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
            {question.paperTitle}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.05] text-slate-500 transition hover:bg-slate-900/[0.1] hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Scrollable Verbatim Problem Body */}
      <div className="lab-scroll flex-1 space-y-3 overflow-y-auto pr-0.5">
        <div className="space-y-2 rounded-[20px] bg-white/70 p-3.5 text-[12.5px] leading-[1.75] text-slate-800 ring-1 ring-white/85 tabular-nums">
          {question.stem.map((paragraph, idx) => (
            <p key={idx} className="whitespace-pre-line">
              {paragraph}
            </p>
          ))}
        </div>

        {question.subQuestions.length > 0 && (
          <div className="space-y-2 rounded-[20px] bg-white/56 p-3.5 text-[12.5px] leading-[1.72] text-slate-800 ring-1 ring-white/80 tabular-nums">
            {question.subQuestions.map((sub, idx) => (
              <div
                key={idx}
                className={
                  idx > 0 ? 'border-t border-slate-900/[0.06] pt-2' : undefined
                }
              >
                {sub}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
