import { backend } from '@/lib/backend';
import { LECTURE_COMPLETE_PERCENT, STORAGE_KEYS, WATCH_SAVE_PERCENT_STEP } from '@/lib/constants';
import { where } from '@/lib/db/types';
import { byNewest } from '@/lib/db/clientQuery';
import { clamp } from '@/lib/utils';
import type { CourseProgress, LectureProgress, WatchState } from '@/types/models';

const { db } = backend;

/** تقدّم محاضرات كورس واحد — استعلام واحد فقط (uid)؛ الكورس يُفلتر في المتصفح */
export async function getCourseLectureProgress(uid: string, courseId: string): Promise<Record<string, LectureProgress>> {
  const snap = await db.getDocs<LectureProgress>(db.query(db.collection('progress'), where('uid', '==', uid)));
  const out: Record<string, LectureProgress> = {};
  for (const doc of snap.docs) {
    const data = doc.data() as LectureProgress;
    if (data.courseId !== courseId) continue;
    out[data.lectureId] = data;
  }
  return out;
}

export async function getLectureProgress(uid: string, lectureId: string): Promise<LectureProgress | null> {
  const snap = await db.getDoc<LectureProgress>(db.doc(`progress/${uid}_${lectureId}`));
  return snap.data() ?? null;
}

export interface WatchProgressInput {
  uid: string;
  courseId: string;
  lectureId: string;
  watchedSeconds: number;
  lastPosition: number;
  duration: number;
  completedLectures: number;
  totalLectures: number;
}

/** الموضع الدقيق للمشاهدة — على جهاز الطالب فقط */
export interface LocalWatchState {
  courseId: string;
  lectureId: string;
  watchedSeconds: number;
  lastPosition: number;
  duration: number;
  updatedAt: number;
}

export interface LastWatchPosition {
  courseId: string;
  lectureId: string;
  position: number;
}

function lectureStorageKey(uid: string, lectureId: string): string {
  return `${STORAGE_KEYS.watchPrefix}${uid}:${lectureId}`;
}

function lastStorageKey(uid: string): string {
  return `${STORAGE_KEYS.watchLast}${uid}`;
}

function readStored<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* التخزين محظور أو ممتلئ — نتجاهل ونكمل بالسيرفر */
  }
}

export function readLocalWatch(uid: string, lectureId: string): LocalWatchState | null {
  const value = readStored<LocalWatchState>(lectureStorageKey(uid, lectureId));
  if (!value || typeof value.watchedSeconds !== 'number') return null;
  return value;
}

/** يحفظ موضع المشاهدة على الجهاز (بدون أي كتابة على السيرفر) */
export function writeLocalWatch(uid: string, state: LocalWatchState): void {
  writeStored(lectureStorageKey(uid, state.lectureId), state);
  writeStored(lastStorageKey(uid), state);
}

export function readLocalLastWatch(uid: string): LocalWatchState | null {
  const value = readStored<LocalWatchState>(lastStorageKey(uid));
  if (!value || typeof value.lastPosition !== 'number') return null;
  return value;
}

/**
 * نقاط الحفظ على السيرفر: كل 10% من مدة المحاضرة، بالإضافة إلى نسبة فتح الامتحان
 * نفسها حتى يُفتح بالضبط لما الطالب يوصلها.
 */
export function watchMilestones(duration: number, minWatchPercent?: number | null): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const points = new Set<number>();
  for (let percent = WATCH_SAVE_PERCENT_STEP; percent <= 100; percent += WATCH_SAVE_PERCENT_STEP) {
    points.add(Math.max(1, Math.round((duration * percent) / 100)));
  }
  if (minWatchPercent && minWatchPercent > 0 && minWatchPercent < 100) {
    points.add(Math.max(1, Math.round((duration * minWatchPercent) / 100)));
  }
  return [...points].sort((a, b) => a - b);
}

/** كام نقطة حفظ اتعدّت بالثواني المشاهدة دي */
export function countReachedMilestones(milestones: number[], watchedSeconds: number): number {
  let reached = 0;
  for (const point of milestones) {
    if (watchedSeconds < point) break;
    reached += 1;
  }
  return reached;
}

function normalizeWatch(input: WatchProgressInput) {
  const duration = Math.max(0, Math.round(input.duration));
  const watchedSeconds = clamp(Math.round(input.watchedSeconds), 0, duration || Number.MAX_SAFE_INTEGER);
  const lastPosition = clamp(Math.round(input.lastPosition), 0, duration || Number.MAX_SAFE_INTEGER);
  const percent = duration > 0 ? clamp(Math.round((watchedSeconds / duration) * 100), 0, 100) : 0;
  const completed = percent >= LECTURE_COMPLETE_PERCENT;
  const total = Math.max(0, input.totalLectures);
  const completedLectures = clamp(input.completedLectures, 0, total);
  return { duration, watchedSeconds, lastPosition, percent, completed, total, completedLectures };
}

/**
 * كتابة واحدة على مستند تقدّم المحاضرة — القواعد بتتحقق من النسبة، وهي اللي بتفتح الامتحان.
 */
export async function saveLectureProgress(input: WatchProgressInput): Promise<void> {
  const { duration, watchedSeconds, lastPosition, percent, completed } = normalizeWatch(input);
  await db.setDoc(
    db.doc(`progress/${input.uid}_${input.lectureId}`),
    {
      id: `${input.uid}_${input.lectureId}`,
      uid: input.uid,
      courseId: input.courseId,
      lectureId: input.lectureId,
      watchedSeconds,
      lastPosition,
      duration,
      percent,
      completed,
      updatedAt: db.serverTimestamp(),
    },
    { merge: true },
  );
}

/**
 * مستند تقدّم الكورس (شريط الإتمام في اللوحة) — يُكتب فقط لما يتغيّر عدد المحاضرات المكتملة.
 */
export async function saveCourseProgress(input: WatchProgressInput): Promise<void> {
  const { lastPosition, total, completedLectures } = normalizeWatch(input);
  await db.setDoc(
    db.doc(`courseProgress/${input.uid}_${input.courseId}`),
    {
      id: `${input.uid}_${input.courseId}`,
      uid: input.uid,
      courseId: input.courseId,
      completedLectures,
      totalLectures: total,
      percent: total > 0 ? Math.round((completedLectures / total) * 100) : 0,
      lastLectureId: input.lectureId,
      lastPosition,
      updatedAt: db.serverTimestamp(),
    },
    { merge: true },
  );
}

/**
 * آخر محاضرة توقّف عندها الطالب: من الجهاز أولاً (أحدث)، ولو مفيش — من السيرفر.
 */
export async function getLastWatchPosition(uid: string): Promise<LastWatchPosition | null> {
  const local = readLocalLastWatch(uid);
  const server = await getWatchState(uid).catch(() => null);
  const serverAt = server ? server.updatedAt.toMillis() : 0;
  if (local && local.updatedAt >= serverAt) {
    return { courseId: local.courseId, lectureId: local.lectureId, position: local.lastPosition };
  }
  if (server) {
    return { courseId: server.courseId, lectureId: server.lectureId, position: server.position };
  }
  return null;
}

export async function getMyCourseProgress(uid: string): Promise<CourseProgress[]> {
  const snap = await db.getDocs<CourseProgress>(db.query(db.collection('courseProgress'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as CourseProgress).sort(byNewest('updatedAt'));
}

export async function getWatchState(uid: string): Promise<WatchState | null> {
  const snap = await db.getDoc<WatchState>(db.doc(`watchState/${uid}`));
  return snap.data() ?? null;
}
