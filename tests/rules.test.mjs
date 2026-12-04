/**
 * اختبارات أمان Firestore — تُشغَّل على محاكي Firebase الرسمي:
 *   npm run test:rules
 * أو على محرك pyric المطابق للإنتاج بدون Java:
 *   node tests/rules.pyric.mjs
 */
import { readFileSync } from 'node:fs';
import { before, after, describe, it } from 'node:test';
import {
  initializeTestEnvironment, assertFails, assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, Timestamp,
} from 'firebase/firestore';

const RULES = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const PROJECT = process.env.GCLOUD_PROJECT || 'demo-el-shamy';
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { host: '127.0.0.1', port: Number(process.env.FIRESTORE_EMULATOR_PORT || 8080), rules: RULES },
  });
});
after(async () => { await env?.cleanup(); });

const now = () => Timestamp.now();
const inDays = (n) => Timestamp.fromMillis(Date.now() + n * 86_400_000);

/** بيانات أساسية: طالب مشترك + تقدّم مكتمل + امتحان منشور */
async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/stu'), { uid: 'stu', role: 'student', blocked: false, name: 'أحمد', points: 0 });
    await setDoc(doc(db, 'users/other'), { uid: 'other', role: 'student', blocked: false, name: 'سارة', points: 0 });
    await setDoc(doc(db, 'users/admin1'), { uid: 'admin1', role: 'admin', blocked: false, name: 'مستر', points: 0 });
    await setDoc(doc(db, 'courses/c1'), { id: 'c1', title: 'كورس', published: true, price: 200 });
    await setDoc(doc(db, 'courses/c1/lectures/l1'), { id: 'l1', title: 'م1' });
    await setDoc(doc(db, 'subscriptions/stu_c1'), { id: 'stu_c1', uid: 'stu', courseId: 'c1', status: 'active', startAt: now(), endAt: inDays(30) });
    await setDoc(doc(db, 'progress/stu_l1'), { id: 'stu_l1', uid: 'stu', courseId: 'c1', lectureId: 'l1', watchedSeconds: 600, lastPosition: 600, duration: 600, percent: 100, completed: true, updatedAt: now() });
    await setDoc(doc(db, 'exams/e1'), {
      id: 'e1', courseId: 'c1', lectureId: 'l1', title: 'امتحان', published: true, durationMinutes: 10,
      attemptsAllowed: 2, minWatchPercent: 50, passPercent: 50, questionCount: 1, totalMarks: 1,
      revealMode: 'after_last', revealAnswers: false,
      stats: { submissions: 0, sumScore: 0, avgScore: 0, passCount: 0 }, createdAt: now(), updatedAt: now(),
    });
  });
}

const attemptShape = (over = {}) => ({
  id: 'stu_e1_1', uid: 'stu', examId: 'e1', courseId: 'c1', attemptNumber: 1,
  status: 'in_progress', answers: {}, startedAt: now(), expiresAt: Timestamp.fromMillis(Date.now() + 600_000),
  submittedAt: null, gradedAt: null, score: null, correctCount: null, totalQuestions: null,
  earnedMarks: null, totalMarks: null, scorePercent: null, passed: null, pointsAwarded: null, review: [],
  ...over,
});
const db = (uid) => env.authenticatedContext(uid).firestore();

describe('بدء الامتحان — البند 1', () => {
  before(seed);

  it('الطالب المشترك يبدأ امتحاناً بنجاح (اختبار إجباري)', async () => {
    await assertSucceeds(setDoc(doc(db('stu'), 'examAttempts/stu_e1_1'), attemptShape()));
  });

  it('الأدمن يبدأ امتحاناً بنجاح', async () => {
    await assertSucceeds(setDoc(doc(db('admin1'), 'examAttempts/admin_e1_1'), attemptShape({ id: 'admin_e1_1', uid: 'admin1' })));
  });

  it('لا يستطيع طالب بدء محاولة باسم طالب آخر', async () => {
    await assertFails(setDoc(doc(db('stu'), 'examAttempts/other_e1_9'), attemptShape({ id: 'other_e1_9', uid: 'other' })));
  });

  it('لا يستطيع بدء محاولة على امتحان غير موجود', async () => {
    await assertFails(setDoc(doc(db('stu'), 'examAttempts/stu_e9_1'), attemptShape({ id: 'stu_e9_1', examId: 'e9' })));
  });

  it('لا يستطيع تجاوز عدد المحاولات المسموح', async () => {
    await assertFails(setDoc(doc(db('stu'), 'examAttempts/stu_e1_9'), attemptShape({ id: 'stu_e1_9', attemptNumber: 9 })));
  });

  it('لا يستطيع البدء بلا اشتراك سارٍ', async () => {
    await assertFails(setDoc(doc(db('other'), 'examAttempts/other_e1_1'), attemptShape({ id: 'other_e1_1', uid: 'other' })));
  });
});
