import { backend } from '@/lib/backend';
import { where } from '@/lib/db/types';
import type { LeaderboardEntry } from '@/types/models';

const { db } = backend;

export interface LeaderboardPage {
  entries: LeaderboardEntry[];
  total: number;
}

/** لوحة شرف الكورس — بلا فهرس مركّب: الترتيب حسب النقاط يتم في المتصفح */
export async function getLeaderboard(courseId: string, pageSize = 50): Promise<LeaderboardPage> {
  const [snap, total] = await Promise.all([
    db.getDocs<LeaderboardEntry>(db.query(db.collection(`leaderboards/${courseId}/students`))),
    db.getCount(db.query(db.collection(`leaderboards/${courseId}/students`))),
  ]);
  const entries = snap.docs
    .map((doc) => doc.data() as LeaderboardEntry)
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0));
  return { entries: entries.slice(0, pageSize), total };
}

export interface MyRank {
  rank: number | null;
  points: number;
  total: number;
}

/** ترتيب الطالب داخل الكورس — استعلام عدّ تجميعي (لا يقرأ المستندات) */
export async function getMyRank(courseId: string, uid: string): Promise<MyRank> {
  const entrySnap = await db.getDoc<LeaderboardEntry>(db.doc(`leaderboards/${courseId}/students/${uid}`));
  const entry = entrySnap.data();
  if (!entry) return { rank: null, points: 0, total: 0 };

  const [higher, total] = await Promise.all([
    db.getCount(db.query(db.collection(`leaderboards/${courseId}/students`), where('points', '>', entry.points))),
    db.getCount(db.query(db.collection(`leaderboards/${courseId}/students`))),
  ]);
  return { rank: higher + 1, points: entry.points, total };
}
