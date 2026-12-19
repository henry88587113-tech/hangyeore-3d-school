// 한겨레중학교 3D 반탈출 — 학교 구조(층·반·과목) 기본 데이터
export const SUBJECTS = [
  { id: 'korean', ko: '국어', emoji: '📖', color: '#e2564a', key: 'subject.korean' },
  { id: 'english', ko: '영어', emoji: '🔤', color: '#3b82f6', key: 'subject.english' },
  { id: 'math', ko: '수학', emoji: '📐', color: '#8b5cf6', key: 'subject.math' },
  { id: 'social', ko: '사회', emoji: '🌏', color: '#f59e0b', key: 'subject.social' },
  { id: 'science', ko: '과학', emoji: '🔬', color: '#16a566', key: 'subject.science' },
];

export const SUBJECT_IDS = SUBJECTS.map((s) => s.id);

export function subjectById(id) {
  return SUBJECTS.find((s) => s.id === id) || null;
}

export function subjectByKo(text) {
  const t = String(text || '').trim().toLowerCase();
  return SUBJECTS.find((s) => s.id === t || s.ko === t || s.key.toLowerCase().endsWith(t)) || null;
}

export const FLOORS = [
  { floor: 1, grade: 1, emoji: '🏫', color: '#3b82f6' },
  { floor: 2, grade: 2, emoji: '🏫', color: '#8b5cf6' },
  { floor: 3, grade: 3, emoji: '🏁', color: '#16a566' },
];

export const QUESTIONS_PER_CLASS = 5; // 국어·영어·수학·사회·과학 각 1문항

// 기본 반 목록 (1층 1-1~1-3, 2층 2-1~2-3, 3층 3-1~3-3)
export const DEFAULT_ROOMS = FLOORS.flatMap((f) =>
  [1, 2, 3].map((n) => ({
    code: `${f.grade}-${n}`,
    floor: f.floor,
    grade: f.grade,
    name: `${f.grade}학년 ${n}반`,
    teacher: '',
    active: true,
    order: n,
    createdAt: '2026-12-20T00:00:00.000Z',
    builtin: true,
  }))
);

export function floorInfo(n) {
  return FLOORS.find((f) => f.floor === Number(n)) || FLOORS[0];
}
