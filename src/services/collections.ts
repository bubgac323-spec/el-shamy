import { backend } from '@/lib/backend';

const { db } = backend;

/** أسماء المجموعات والمسارات — مكان واحد لتفادي الأخطاء المطبعية */
export const COL = {
  users: 'users',
  courses: 'courses',
  sections: (courseId: string) => `courses/${courseId}/sections`,
  lectures: (courseId: string) => `courses/${courseId}/lectures`,
  lectureSecrets: 'lectureSecrets',
  exams: 'exams',
  questions: (examId: string) => `exams/${examId}/questions`,
  answerKeys: (examId: string) => `exams/${examId}/answerKeys`,
  examProgress: 'examProgress',
  examAttempts: 'examAttempts',
  progress: 'progress',
  courseProgress: 'courseProgress',
  watchState: 'watchState',
  paymentRequests: 'paymentRequests',
  subscriptions: 'subscriptions',
  codes: 'codes',
  groups: 'groups',
  groupMembers: 'groupMembers',
  attendanceSessions: 'attendanceSessions',
  attendanceSecrets: 'attendanceSecrets',
  attendanceRecords: 'attendanceRecords',
  leaderboard: (courseId: string) => `leaderboards/${courseId}/students`,
  settings: 'settings',
  notifications: (uid: string) => `notifications/${uid}/items`,
} as const;

/** حذف مجموعة مسارات على دفعات (الحد الأقصى للـ batch هو 500 عملية) */
export async function deletePaths(paths: string[]): Promise<void> {
  for (let i = 0; i < paths.length; i += 400) {
    const batch = db.batch();
    for (const path of paths.slice(i, i + 400)) batch.delete(db.doc(path));
    await batch.commit();
  }
}
