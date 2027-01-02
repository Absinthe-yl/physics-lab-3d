import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Atom,
  Box,
  Flame,
  GraduationCap,
  Search,
  Smartphone,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { isNativeApp } from '../core/native/capacitorBridge';
import {
  matchesModuleQuery,
  PHYSICS_SUBJECTS,
  PhysicsModuleDefinition,
  PhysicsSubject,
  resolveModuleSubject,
} from '../core/types';
import { ModulePreview } from './ModulePreview';

type SectionFilter = 'all' | 'experiment' | 'exam';
type SubjectFilter = 'all' | PhysicsSubject;

interface HomePageProps {
  modules: PhysicsModuleDefinition[];
  onOpenModule: (id: string) => void;
}

const FILTER_OPTIONS: { value: SectionFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'experiment', label: '物理模型' },
  { value: 'exam', label: '热门试题模型' },
];

const UPCOMING_EXAM_TOPICS = ['板块模型', '传送带', '弹簧碰撞', '电磁复合场'];

const SUBJECT_ICON: Record<PhysicsSubject, React.ReactNode> = {
  mechanics: <Box className="h-5 w-5" />,
  electromagnetism: <Zap className="h-5 w-5" />,
  thermodynamics: <Flame className="h-5 w-5" />,
  optics: <Sun className="h-5 w-5" />,
  atomic: <Atom className="h-5 w-5" />,
};

interface SavedHomeState {
  scrollTop: number;
  filter: SectionFilter;
  subjectFilter: SubjectFilter;
  searchQuery: string;
}

const HOME_STATE_KEY = 'physics-lab-home-state-v1';

let cachedHomeState: SavedHomeState | null = null;

function readSavedHomeState(): SavedHomeState {
  if (cachedHomeState) return cachedHomeState;
  try {
    const raw = window.sessionStorage.getItem(HOME_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedHomeState>;
      cachedHomeState = {
        scrollTop: typeof parsed.scrollTop === 'number' ? parsed.scrollTop : 0,
        filter:
          parsed.filter === 'experiment' || parsed.filter === 'exam'
            ? parsed.filter
            : 'all',
        subjectFilter:
          parsed.subjectFilter &&
          ['all', 'mechanics', 'electromagnetism', 'thermodynamics', 'optics', 'atomic'].includes(
            parsed.subjectFilter
          )
            ? parsed.subjectFilter
            : 'all',
        searchQuery: typeof parsed.searchQuery === 'string' ? parsed.searchQuery : '',
      };
      return cachedHomeState;
    }
  } catch {
    // Ignore storage read errors
  }
  return { scrollTop: 0, filter: 'all', subjectFilter: 'all', searchQuery: '' };
}

function persistHomeState(next: SavedHomeState): void {
  cachedHomeState = next;
  try {
    window.sessionStorage.setItem(HOME_STATE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

export const HomePage: React.FC<HomePageProps> = ({
  modules,
  onOpenModule,
}) => {
  const initial = readSavedHomeState();
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [filter, setFilter] = useState<SectionFilter>(initial.filter);
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilter>(initial.subjectFilter);
  const [searchQuery, setSearchQuery] = useState(initial.searchQuery);
  const [isMobileOrApp, setIsMobileOrApp] = useState<boolean>(() => {
    if (isNativeApp()) return true;
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });

  useEffect(() => {
    if (isNativeApp()) {
      setIsMobileOrApp(true);
      return;
    }
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileOrApp(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const saved = readSavedHomeState();
    if (saved.scrollTop > 0) {
      el.scrollTop = saved.scrollTop;
      requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = saved.scrollTop;
        }
      });
    }
  }, []);

  const handleCardClick = (id: string) => {
    const scrollTop = scrollContainerRef.current?.scrollTop ?? 0;
    persistHomeState({ scrollTop, filter, subjectFilter, searchQuery });
    onOpenModule(id);
  };

  const hasQuery = searchQuery.trim().length > 0;
  const matchedModules = hasQuery
    ? modules.filter((m) => matchesModuleQuery(m, searchQuery))
    : modules;

  const physicsModels = matchedModules.filter((m) => m.category === 'experiment');
  const examModels = matchedModules.filter((m) => m.category === 'exam');

  const filteredPhysicsModels =
    subjectFilter === 'all'
      ? physicsModels
      : physicsModels.filter((m) => resolveModuleSubject(m) === subjectFilter);

  const activeSubjectMeta =
    subjectFilter === 'all'
      ? null
      : PHYSICS_SUBJECTS.find((s) => s.id === subjectFilter) ?? null;

  const filterAllowsPhysics = filter === 'all' || filter === 'experiment';
  const filterAllowsExams = filter === 'all' || filter === 'exam';
  // Search is global: while a query is present, only sections that actually
  // match are shown, so searching from "热门试题模型" never hides a physics model.
  const showPhysics = hasQuery
    ? filterAllowsPhysics && filteredPhysicsModels.length > 0
    : filterAllowsPhysics;
  const showExams = hasQuery
    ? filterAllowsExams && examModels.length > 0
    : filterAllowsExams;
  const showNoResults = hasQuery && !showPhysics && !showExams;

  const renderModuleCard = (mod: PhysicsModuleDefinition) => {
    const isExam = mod.category === 'exam';

    if (isMobileOrApp) {
      return (
        <button
          key={mod.id}
          type="button"
          onClick={() => handleCardClick(mod.id)}
          className="liquid-glass-sheet group flex flex-col overflow-hidden rounded-[16px] p-1.5 text-left transition-all duration-200 active:scale-[0.97] cursor-pointer"
        >
          {/* Compact 4:3 Preview Stage for 3-column mobile/app grid */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-[#edf0f5] ring-1 ring-slate-900/[0.05]">
            <ModulePreview moduleId={mod.id} category={mod.category} />

            {mod.tag && (
              <span
                className={`liquid-glass absolute left-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold leading-none ${
                  isExam ? 'text-blue-700' : 'text-rose-700'
                }`}
              >
                {mod.tag}
              </span>
            )}
          </div>

          {/* Crisp Compact Card Footer */}
          <div className="px-1 pb-0.5 pt-1.5">
            <h3 className="line-clamp-2 text-[11.5px] font-semibold leading-[1.32] tracking-tight text-slate-900">
              {mod.title}
            </h3>
            {mod.examMeta && (
              <p
                title={`${mod.examMeta.paperName} ${mod.examMeta.questionNumber}`}
                className="mt-0.5 truncate text-[9.5px] font-medium leading-tight text-slate-500"
              >
                {mod.examMeta.paperName}
              </p>
            )}
          </div>
        </button>
      );
    }

    return (
      <button
        key={mod.id}
        type="button"
        onClick={() => handleCardClick(mod.id)}
        className="liquid-glass-sheet group flex flex-col overflow-hidden rounded-[26px] p-2.5 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_28px_64px_rgba(15,23,42,0.12)] active:scale-[0.99] cursor-pointer"
      >
        {/* 16:10 Apparatus Preview Stage */}
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[19px] bg-[#edf0f5] ring-1 ring-slate-900/[0.05]">
          <ModulePreview moduleId={mod.id} category={mod.category} />

          {/* Top-left subtle category/subject frosted badge */}
          {mod.tag && (
            <span
              className={`liquid-glass absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                isExam ? 'text-blue-700' : 'text-rose-700'
              }`}
            >
              {mod.tag}
            </span>
          )}

          {/* Top-right formula pill when available */}
          {mod.formula && (
            <span className="liquid-glass absolute bottom-3 right-3 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold tracking-tight text-slate-700 tabular-nums">
              {mod.formula}
            </span>
          )}
        </div>

        {/* Clean Card Footer */}
        <div className="flex items-start justify-between gap-3 px-2.5 pb-1.5 pt-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-[16px] font-semibold tracking-tight text-slate-900">
              {mod.title}
            </h3>
            {mod.examMeta ? (
              <p
                title={`${mod.examMeta.paperName} ${mod.examMeta.questionNumber}`}
                className="mt-1 line-clamp-2 text-[11.5px] font-medium leading-snug text-slate-500"
              >
                {mod.examMeta.paperName} {mod.examMeta.questionNumber}
              </p>
            ) : (
              mod.summary && (
                <p className="mt-1 truncate text-[12px] font-medium text-slate-500">
                  {mod.summary}
                </p>
              )
            )}
          </div>

          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.06] text-slate-600 transition-all duration-200 group-hover:bg-slate-900 group-hover:text-white">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
      </button>
    );
  };

  return (
    <div
      ref={scrollContainerRef}
      onScroll={(e) => {
        persistHomeState({
          scrollTop: e.currentTarget.scrollTop,
          filter,
          subjectFilter,
          searchQuery,
        });
      }}
      className="lab-scroll relative h-[100dvh] w-screen overflow-y-auto overscroll-y-contain bg-[#eff1f5] text-slate-900 select-none"
    >
      {/* Subtle Architectural Laboratory Grid Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage: `
            radial-gradient(ellipse 80% 55% at 50% -10%, rgba(255, 255, 255, 0.92), transparent 70%),
            linear-gradient(to right, rgba(148, 163, 184, 0.13) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(148, 163, 184, 0.13) 1px, transparent 1px)
          `,
          backgroundSize: '100% 100%, 44px 44px, 44px 44px',
        }}
      />

      {/* Main Content Container */}
      <div className="relative mx-auto flex min-h-full max-w-[1120px] flex-col px-4 pb-[max(48px,env(safe-area-inset-bottom))] pt-[max(28px,env(safe-area-inset-top))] sm:px-8 sm:pb-16 sm:pt-10 lg:px-10 lg:pt-12">
        {/* Minimal iOS 26 Top Bar */}
        <header className="mb-7 flex flex-col gap-3.5 sm:mb-10 lg:mb-12 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight text-slate-900 sm:text-[28px] lg:text-[32px]">
              高中物理 3D 实验室
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <p className="text-[12px] font-medium text-slate-500 sm:text-[12.5px]">
                联系我们QQ群：720494299
              </p>
              {!isNativeApp() && (
                <a
                  href="#/download"
                  className="liquid-glass inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium text-slate-700 transition hover:text-slate-950 active:scale-95"
                >
                  <Smartphone className="h-3 w-3 text-slate-500" />
                  下载安卓版
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            {/* Compact Liquid Glass Search Bar */}
            <label className="liquid-glass flex h-9.5 w-full items-center gap-2 rounded-full px-3.5 text-slate-700 focus-within:ring-2 focus-within:ring-slate-900/15 sm:w-[248px]">
              <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  const nextQuery = e.target.value;
                  setSearchQuery(nextQuery);
                  if (nextQuery.trim()) {
                    setFilter('all');
                    setSubjectFilter('all');
                  }
                }}
                placeholder="搜索卷名、题号或模型"
                aria-label="搜索卷名、题号或模型"
                className="w-full bg-transparent text-[12.5px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none select-text"
              />
              {hasQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空搜索"
                  className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-slate-900/[0.08] text-slate-500 transition hover:bg-slate-900/[0.14] hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </label>

            {/* Floating Liquid Glass Section Filter */}
            <nav
              aria-label="模型分区切换"
              className="liquid-glass grid w-full grid-cols-3 items-center gap-0.5 rounded-full p-1 sm:inline-flex sm:w-fit"
            >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFilter(opt.value)}
                  className={`rounded-full px-2.5 py-1.5 text-center text-[12.5px] font-medium transition-all duration-200 cursor-pointer sm:px-4 ${
                    active
                      ? 'liquid-glass-active text-slate-900'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </nav>
          </div>
        </header>

        {/* Two Core Sections */}
        <main className="space-y-9 sm:space-y-11 lg:space-y-12">
          {showNoResults && (
            <section className="liquid-glass-sheet flex flex-col items-start justify-between gap-4 rounded-[24px] px-4 py-5 sm:rounded-[26px] sm:px-6 sm:py-7 lg:flex-row lg:items-center">
              <div className="flex items-center gap-3.5 sm:gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-900/[0.06] text-slate-600 sm:h-12 sm:w-12">
                  <Search className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[14.5px] font-semibold text-slate-800 sm:text-[15px]">
                    没有找到匹配“{searchQuery.trim()}”的模型
                  </div>
                  <div className="mt-0.5 text-[12px] text-slate-500 sm:mt-1 sm:text-[12.5px]">
                    可以试试模型名、卷名、题号或知识点关键词
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilter('all');
                  setSubjectFilter('all');
                }}
                className="rounded-full bg-slate-900 px-4 py-1.5 text-[12.5px] font-medium text-white transition hover:bg-slate-800 active:scale-95 cursor-pointer"
              >
                清空搜索
              </button>
            </section>
          )}
          {/* Section 1: 物理模型 */}
          {showPhysics && (
            <section aria-labelledby="section-physics-models">
              <div className="mb-3.5 flex items-center justify-between border-b border-slate-900/[0.07] pb-2.5 sm:mb-4 sm:pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="liquid-glass flex h-8 w-8 items-center justify-center rounded-full text-rose-700">
                    <Box className="h-4 w-4" />
                  </span>
                  <h2
                    id="section-physics-models"
                    className="text-[17px] font-semibold tracking-tight text-slate-900 sm:text-[18px]"
                  >
                    物理模型
                  </h2>
                </div>
                <span className="text-[12px] font-medium text-slate-500 tabular-nums sm:text-[12.5px]">
                  {filteredPhysicsModels.length} 个模型
                </span>
              </div>

              {/* High-School Physics Branch Sub-Categories (力 电 热 光 原) */}
              <div
                role="tablist"
                aria-label="物理学科分类"
                className="no-scrollbar mb-4 flex items-center gap-1.5 overflow-x-auto pb-1 sm:mb-5 sm:gap-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={subjectFilter === 'all'}
                  onClick={() => setSubjectFilter('all')}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-all duration-200 cursor-pointer ${
                    subjectFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'liquid-glass text-slate-600 hover:text-slate-900'
                  }`}
                >
                  全部
                </button>
                {PHYSICS_SUBJECTS.map((subj) => {
                  const active = subjectFilter === subj.id;
                  const count = physicsModels.filter(
                    (m) => resolveModuleSubject(m) === subj.id
                  ).length;
                  return (
                    <button
                      key={subj.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSubjectFilter(subj.id)}
                      className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-all duration-200 cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'liquid-glass text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{subj.label}</span>
                      {count > 0 && (
                        <span
                          className={`text-[11px] tabular-nums ${
                            active ? 'text-white/75' : 'text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {filteredPhysicsModels.length > 0 ? (
                <div
                  className={
                    isMobileOrApp
                      ? 'grid grid-cols-3 gap-2 sm:gap-3'
                      : 'grid grid-cols-2 gap-5 lg:grid-cols-3 lg:gap-6'
                  }
                >
                  {filteredPhysicsModels.map(renderModuleCard)}
                </div>
              ) : (
                <div className="liquid-glass-sheet flex flex-col items-start justify-between gap-4 rounded-[24px] px-4 py-5 sm:rounded-[26px] sm:px-6 sm:py-7 lg:flex-row lg:items-center">
                  <div className="flex items-center gap-3.5 sm:gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-600/[0.08] text-rose-700 sm:h-12 sm:w-12">
                      {activeSubjectMeta ? SUBJECT_ICON[activeSubjectMeta.id] : <Box className="h-5 w-5" />}
                    </div>
                    <div>
                      <div className="text-[14.5px] font-semibold text-slate-800 sm:text-[15px]">
                        暂无已收录{activeSubjectMeta?.label ?? ''}模型
                      </div>
                      <div className="mt-0.5 text-[12px] text-slate-500 sm:mt-1 sm:text-[12.5px]">
                        高中{activeSubjectMeta?.label ?? '物理'}经典实验 3D 交互模型将在此展示
                      </div>
                    </div>
                  </div>

                  {activeSubjectMeta && (
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {activeSubjectMeta.topics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded-full bg-white/75 px-3 py-1 text-[11.5px] font-medium text-slate-600 ring-1 ring-slate-900/[0.06] sm:text-[12px]"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Section 2: 热门试题模型 */}
          {showExams && (
            <section aria-labelledby="section-exam-models">
              <div className="mb-4 flex items-center justify-between border-b border-slate-900/[0.07] pb-2.5 sm:mb-5 sm:pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="liquid-glass flex h-8 w-8 items-center justify-center rounded-full text-blue-700">
                    <GraduationCap className="h-4 w-4" />
                  </span>
                  <h2
                    id="section-exam-models"
                    className="text-[17px] font-semibold tracking-tight text-slate-900 sm:text-[18px]"
                  >
                    热门试题模型
                  </h2>
                </div>
                <span className="text-[12px] font-medium text-slate-500 tabular-nums sm:text-[12.5px]">
                  {examModels.length} 道压轴题
                </span>
              </div>

              {examModels.length > 0 ? (
                <div
                  className={
                    isMobileOrApp
                      ? 'grid grid-cols-3 gap-2 sm:gap-3'
                      : 'grid grid-cols-2 gap-5 lg:grid-cols-3 lg:gap-6'
                  }
                >
                  {examModels.map(renderModuleCard)}
                </div>
              ) : (
                <div className="liquid-glass-sheet flex flex-col items-start justify-between gap-4 rounded-[24px] px-4 py-5 sm:rounded-[26px] sm:px-6 sm:py-7 lg:flex-row lg:items-center">
                  <div className="flex items-center gap-3.5 sm:gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600/[0.08] text-blue-700 sm:h-12 sm:w-12">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[14.5px] font-semibold text-slate-800 sm:text-[15px]">
                        暂无已收录试题模型
                      </div>
                      <div className="mt-0.5 text-[12px] text-slate-500 sm:mt-1 sm:text-[12.5px]">
                        高考真题与名校模考压轴题 3D 建模动画将在此展示
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {UPCOMING_EXAM_TOPICS.map((topic) => (
                      <span
                        key={topic}
                        className="rounded-full bg-white/75 px-3 py-1 text-[11.5px] font-medium text-slate-600 ring-1 ring-slate-900/[0.06] sm:text-[12px]"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
};
