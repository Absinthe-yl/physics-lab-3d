import type React from 'react';

export type ModuleCategory = 'experiment' | 'exam';

/** Canonical Chinese high-school physics branches (力 电 热 光 原) */
export type PhysicsSubject =
  | 'mechanics'
  | 'electromagnetism'
  | 'thermodynamics'
  | 'optics'
  | 'atomic';

export interface PhysicsSubjectMeta {
  id: PhysicsSubject;
  label: string;
  topics: string[];
}

export const PHYSICS_SUBJECTS: PhysicsSubjectMeta[] = [
  {
    id: 'mechanics',
    label: '力学',
    topics: ['杠杆平衡', '平抛运动', '斜面滑块', '简谐振动'],
  },
  {
    id: 'electromagnetism',
    label: '电磁学',
    topics: ['带电粒子偏转', '导体棒切割', '电磁感应', '恒定电流'],
  },
  {
    id: 'thermodynamics',
    label: '热学',
    topics: ['理想气体', '等温压缩', '分子热运动', '热力学定律'],
  },
  {
    id: 'optics',
    label: '光学',
    topics: ['光的折射', '全反射棱镜', '双缝干涉', '光的衍射'],
  },
  {
    id: 'atomic',
    label: '原子物理',
    topics: ['光电效应', '氢原子能级', 'α 粒子散射', '原子核衰变'],
  },
];

export function resolveModuleSubject(
  mod: Pick<PhysicsModuleDefinition, 'subject' | 'tag'>
): PhysicsSubject | undefined {
  if (mod.subject) return mod.subject;
  const tag = mod.tag ?? '';
  if (tag.includes('力') || tag.includes('运动') || tag.includes('振动')) return 'mechanics';
  if (tag.includes('电') || tag.includes('磁')) return 'electromagnetism';
  if (tag.includes('热')) return 'thermodynamics';
  if (tag.includes('光')) return 'optics';
  if (tag.includes('原') || tag.includes('核') || tag.includes('近代')) return 'atomic';
  return undefined;
}

export interface CameraPresetConfig {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  /**
   * Optional per-preset horizontal half-span for narrow/portrait screens.
   * Close-up presets (e.g. a screen or detail view) can use a smaller value
   * than the whole-apparatus default so they stay genuinely close on phones.
   */
  minHorizontalHalfSpan?: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

export interface ExamPaperMetadata {
  /** Full official exam paper name, e.g. '2026届江西省名校联盟高三阶段性教学质量监测卷(一)' */
  paperName: string;
  /** Question number label, e.g. '第14题' or '第15题' */
  questionNumber: string;
  /** Exam year, e.g. 2026 */
  year?: number;
  /** Province, alliance, or exam organizer */
  source?: string;
  /** Searchable physics model / knowledge keywords */
  keywords?: string[];
}

export interface PhysicsModuleDefinition {
  /** Unique URL slug, e.g. 'lever-balance' or '2025-gaokao-plate-block' */
  id: string;
  /** Concise display title */
  title: string;
  /** 'experiment' for classic labs, 'exam' for exam finale problem animations */
  category: ModuleCategory;
  /** High-school physics subject branch */
  subject?: PhysicsSubject;
  /** Optional short metadata tag, e.g. '力学' or '第15题' */
  tag?: string;
  /** Structured exam metadata for full paper name display and search indexing */
  examMeta?: ExamPaperMetadata;
  /** Optional core physics formula displayed on homepage cards */
  formula?: string;
  /** Optional short capability keywords separated by spaces */
  summary?: string;
  /** Main React view component */
  component: React.ComponentType<{
    focusMode: boolean;
    onToggleFocus: () => void;
  }>;
}

/**
 * Matches a search query (space-separated tokens) against a module's title,
 * full exam paper name, question number, year, source, summary, and keywords.
 */
export function matchesModuleQuery(
  mod: PhysicsModuleDefinition,
  rawQuery: string
): boolean {
  const tokens = rawQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = [
    mod.title,
    mod.tag,
    mod.summary,
    mod.formula,
    mod.examMeta?.paperName,
    mod.examMeta?.questionNumber,
    mod.examMeta?.source,
    mod.examMeta?.year ? String(mod.examMeta.year) : undefined,
    ...(mod.examMeta?.keywords ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return tokens.every((tok) => haystack.includes(tok));
}
