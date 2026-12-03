import { backend } from '@/lib/backend';
import { LECTURE_COMPLETE_PERCENT } from '@/lib/constants';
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

/**
 * يحفظ موضع المشاهدة في 3 مستندات بكتابة واحدة (batch):
 * تقدّم المحاضرة + تقدّم الكورس + آخر محاضرة (للوحة الطالب).
 */
export async function saveWatchProgress(input: WatchProgressInput): Promise<void> {
  const duration = Math.max(0, Math.round(input.duration));
  const watchedSeconds = clamp(Math.round(input.watchedSeconds), 0, duration || Number.MAX_SAFE_INTEGER);
  const lastPosition = clamp(Math.round(input.lastPosition), 0, duration || Number.MAX_SAFE_INTEGER);
  const percent = duration > 0 ? clamp(Math.round((watchedSeconds / duration) * 100), 0, 100) : 0;
  const completed = percent >= LECTURE_COMPLETE_PERCENT;
  const total = Math.max(0, input.totalLectures);
  const completedLectures = clamp(input.completedLectures, 0, total);
  const now = db.serverTimestamp();

  const batch = db.batch();
  batch.set(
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
      updatedAt: now,
    },
    { merge: true },
  );
  batch.set(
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
      updatedAt: now,
    },
    { merge: true },
  );
  batch.set(
    db.doc(`watchState/${input.uid}`),
    {
      id: input.uid,
      uid: input.uid,
      courseId: input.courseId,
      lectureId: input.lectureId,
      position: lastPosition,
      duration,
      updatedAt: now,
    },
    { merge: true },
  );
  await batch.commit();
}

export async function getMyCourseProgress(uid: string): Promise<CourseProgress[]> {
  const snap = await db.getDocs<CourseProgress>(db.query(db.collection('courseProgress'), where('uid', '==', uid)));
  return snap.docs.map((doc) => doc.data() as CourseProgress).sort(byNewest('updatedAt'));
}

export async function getWatchState(uid: string): Promise<WatchState | null> {
  const snap = await db.getDoc<WatchState>(db.doc(`watchState/${uid}`));
  return snap.data() ?? null;
}
