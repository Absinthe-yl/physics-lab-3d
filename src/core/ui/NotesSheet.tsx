import React, { useEffect, useRef, useState } from 'react';
import { Download, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  loadNotesForModule,
  NOTE_KIND_META,
  NoteInkKind,
  PhysicsNoteItem,
  QUICK_PHYSICS_SYMBOLS,
  resetNotesForModule,
  saveNotesForModule,
} from '../data/modelNotes';

interface NotesSheetProps {
  moduleId: string;
  moduleTitle: string;
  isExam?: boolean;
  onClose: () => void;
}

type NoteFilter = 'all' | NoteInkKind;

export const NotesSheet: React.FC<NotesSheetProps> = ({
  moduleId,
  moduleTitle,
  isExam = false,
  onClose,
}) => {
  const filterTabs: { id: NoteFilter; label: string }[] = isExam
    ? [
        { id: 'all', label: '全部' },
        { id: 'conclusion', label: '答案' },
        { id: 'formula', label: '解答' },
        { id: 'note', label: '笔记' },
      ]
    : [
        { id: 'all', label: '全部' },
        { id: 'conclusion', label: '结论' },
        { id: 'formula', label: '公式' },
        { id: 'note', label: '笔记' },
      ];

  const getKindLabels = (kind: NoteInkKind) => {
    if (!isExam) {
      return {
        label: NOTE_KIND_META[kind].label,
        shortLabel: NOTE_KIND_META[kind].shortLabel,
      };
    }
    if (kind === 'conclusion') return { label: '红笔 答案', shortLabel: '答案' };
    if (kind === 'formula') return { label: '蓝笔 解答', shortLabel: '解答' };
    return { label: '黑笔 笔记', shortLabel: '笔记' };
  };
  const [notes, setNotes] = useState<PhysicsNoteItem[]>(() =>
    loadNotesForModule(moduleId)
  );
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [restoreArmed, setRestoreArmed] = useState(false);

  const [draftKind, setDraftKind] = useState<NoteInkKind>('conclusion');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setNotes(loadNotesForModule(moduleId));
  }, [moduleId]);

  useEffect(() => {
    if (!restoreArmed) return;
    const timer = window.setTimeout(() => setRestoreArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [restoreArmed]);

  const persist = (next: PhysicsNoteItem[]) => {
    setNotes(next);
    saveNotesForModule(moduleId, next);
  };

  const openNewComposer = () => {
    setEditingId(null);
    setDraftKind(filter === 'all' ? 'note' : filter);
    setDraftTitle('');
    setDraftBody('');
    setComposerOpen(true);
  };

  const openEditComposer = (item: PhysicsNoteItem) => {
    setEditingId(item.id);
    setDraftKind(item.kind);
    setDraftTitle(item.title);
    setDraftBody(item.body);
    setComposerOpen(true);
  };

  const handleSaveDraft = () => {
    const cleanTitle = draftTitle.trim();
    const cleanBody = draftBody.trim();
    if (!cleanTitle && !cleanBody) return;

    const finalTitle =
      cleanTitle || (draftKind === 'conclusion' ? '重点结论' : draftKind === 'formula' ? '公式推导' : '物理笔记');

    const nowLabel = new Date().toLocaleDateString('zh-CN', {
      month: 'numeric',
      day: 'numeric',
    });

    if (editingId) {
      persist(
        notes.map((n) =>
          n.id === editingId
            ? {
                ...n,
                kind: draftKind,
                title: finalTitle,
                body: cleanBody,
                updatedAt: nowLabel,
              }
            : n
        )
      );
    } else {
      const created: PhysicsNoteItem = {
        id: `custom-${Date.now()}`,
        kind: draftKind,
        title: finalTitle,
        body: cleanBody,
        updatedAt: nowLabel,
      };
      persist([created, ...notes]);
    }

    setComposerOpen(false);
    setEditingId(null);
    setDraftTitle('');
    setDraftBody('');
  };

  const handleDelete = (id: string) => {
    persist(notes.filter((n) => n.id !== id));
    if (editingId === id) {
      setComposerOpen(false);
      setEditingId(null);
    }
  };

  const handleRestoreDefaults = () => {
    const restored = resetNotesForModule(moduleId);
    setNotes(restored);
    setComposerOpen(false);
    setEditingId(null);
  };

  const handleExportTxt = () => {
    const lines = [
      moduleTitle,
      '========================================',
      '',
      ...notes.flatMap((n) => [
        `【${getKindLabels(n.kind).shortLabel}】${n.title}`,
        n.body,
        '',
      ]),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${moduleTitle}-物理笔记.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const insertSymbol = (sym: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraftBody((prev) => prev + sym);
      return;
    }
    const start = el.selectionStart ?? draftBody.length;
    const end = el.selectionEnd ?? draftBody.length;
    const next = draftBody.slice(0, start) + sym + draftBody.slice(end);
    setDraftBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + sym.length, start + sym.length);
    });
  };

  const filteredNotes =
    filter === 'all' ? notes : notes.filter((n) => n.kind === filter);

  return (
    <div className="liquid-glass-sheet lab-scroll pointer-events-auto flex w-full max-w-[384px] sm:w-[372px] max-h-[calc(100dvh-110px)] flex-col overflow-hidden rounded-[26px] sm:rounded-[28px] p-4 sm:p-5 text-slate-900 select-text">
      {/* Header */}
      <div className="mb-3 flex shrink-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-tight text-slate-900">
            {isExam ? '标准答案与笔记' : '物理笔记'}
          </div>
          <div className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
            {moduleTitle}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={openNewComposer}
            className="flex h-7 items-center gap-1 rounded-full bg-slate-900 px-2.5 text-[11.5px] font-medium text-white transition hover:bg-slate-800 active:scale-95 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            写笔记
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

      {/* Category Filter Pills */}
      <div className="mb-3 grid shrink-0 grid-cols-4 rounded-full bg-slate-900/[0.06] p-0.5 text-[11.5px] font-medium">
        {filterTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full py-1 transition cursor-pointer ${
                active
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="lab-scroll flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {/* Inline Three-Color Note Composer */}
        {composerOpen && (
          <div className="rounded-[20px] bg-white/80 p-3.5 ring-1 ring-slate-900/[0.08] shadow-xs">
            <div className="mb-2.5 grid grid-cols-3 gap-1.5 text-[11.5px] font-medium">
              {(['conclusion', 'formula', 'note'] as const).map((kind) => {
                const { label } = getKindLabels(kind);
                const active = draftKind === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setDraftKind(kind)}
                    className={`rounded-full py-1 text-center transition cursor-pointer ${
                      active
                        ? kind === 'conclusion'
                          ? 'bg-rose-600 text-white'
                          : kind === 'formula'
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-800 text-white'
                        : 'bg-slate-900/[0.05] text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="标题（如：稳态速度比、易错点）"
              className="mb-2 w-full rounded-xl bg-slate-900/[0.04] px-3 py-1.5 text-[12.5px] font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:ring-1 focus:ring-slate-900/20"
            />

            <textarea
              ref={textareaRef}
              rows={4}
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              placeholder="写下定理、公式推导或解题结论…"
              className="lab-scroll w-full resize-none rounded-xl bg-slate-900/[0.04] px-3 py-2 text-[12px] leading-relaxed text-slate-800 placeholder:text-slate-400 outline-none focus:bg-white focus:ring-1 focus:ring-slate-900/20"
            />

            {/* Quick Physics Symbol Bar */}
            <div className="mt-2 flex flex-wrap gap-1">
              {QUICK_PHYSICS_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => insertSymbol(sym)}
                  className="flex h-6 min-w-[24px] items-center justify-center rounded-md bg-slate-900/[0.05] px-1.5 text-[11.5px] font-medium text-slate-700 transition hover:bg-slate-900/[0.12] cursor-pointer"
                >
                  {sym}
                </button>
              ))}
            </div>

            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setComposerOpen(false);
                  setEditingId(null);
                }}
                className="rounded-full px-3 py-1 text-[12px] font-medium text-slate-500 transition hover:bg-slate-900/[0.06] hover:text-slate-800 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={!draftTitle.trim() && !draftBody.trim()}
                className="rounded-full bg-slate-900 px-3.5 py-1 text-[12px] font-medium text-white transition hover:bg-slate-800 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                {editingId ? '保存修改' : '保存笔记'}
              </button>
            </div>
          </div>
        )}

        {/* Note List (Three-color high-school ruled notebook cards) */}
        {filteredNotes.length > 0 ? (
          filteredNotes.map((item) => {
            const meta = NOTE_KIND_META[item.kind];
            const { shortLabel } = getKindLabels(item.kind);
            return (
              <article
                key={item.id}
                className="group relative overflow-hidden rounded-[18px] bg-white/68 py-3 pl-4 pr-3.5 ring-1 ring-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.92)]"
              >
                {/* Left Ink Bar (Red / Blue / Black) */}
                <div
                  className={`absolute inset-y-2.5 left-1.5 w-[3px] rounded-full ${meta.accentBar}`}
                />

                <div className="mb-1.5 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${meta.badgeBg}`}
                    >
                      {shortLabel}
                    </span>
                    <h4
                      className={`truncate text-[13px] font-semibold ${meta.titleColor}`}
                    >
                      {item.title}
                    </h4>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => openEditComposer(item)}
                      aria-label="编辑笔记"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-900/[0.06] hover:text-slate-800 cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label="删除笔记"
                      className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div
                  className={`whitespace-pre-line text-[12px] leading-[1.68] ${
                    item.kind === 'formula'
                      ? 'font-medium text-blue-950/90 tabular-nums'
                      : item.kind === 'conclusion'
                        ? 'text-slate-800'
                        : 'text-slate-700'
                  }`}
                >
                  {item.body}
                </div>
              </article>
            );
          })
        ) : (
          <div className="rounded-[18px] bg-white/55 px-4 py-6 text-center text-[12px] text-slate-500 ring-1 ring-white/80">
            当前分类暂无笔记，点击右上角「写笔记」即可记录
          </div>
        )}
      </div>

      {/* Quiet Footer */}
      <div className="mt-3 flex shrink-0 items-center justify-between border-t border-slate-900/[0.07] pt-2.5 text-[11px] text-slate-400">
        <span className="tabular-nums">共 {notes.length} 条 本地自动保存</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportTxt}
            className="inline-flex items-center gap-1 text-slate-500 transition hover:text-slate-900 cursor-pointer"
          >
            <Download className="h-3 w-3" />
            导出 txt
          </button>
          <button
            type="button"
            onClick={() => {
              if (!restoreArmed) {
                setRestoreArmed(true);
                return;
              }
              setRestoreArmed(false);
              handleRestoreDefaults();
            }}
            title="恢复内置笔记会清空你自己写的笔记"
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              restoreArmed ? 'font-medium text-rose-600' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            {restoreArmed ? '再点一次清空' : '恢复默认'}
          </button>
        </div>
      </div>
    </div>
  );
};
