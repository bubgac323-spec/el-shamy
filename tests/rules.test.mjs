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
  doc, getDoc, getDocs, collection, query, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp, writeBatch,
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
    await setDoc(doc(db, 'users/stu'), { uid: 'stu', role: 'student', blocked: false, name: 'أحمد', phone: '01012345678', points: 0 });
    await setDoc(doc(db, 'users/other'), { uid: 'other', role: 'student', blocked: false, name: 'سارة', phone: '01098765432', points: 0 });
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

/* ═══════════════════ أكواد التفعيل ═══════════════════ */
describe('أكواد التفعيل', () => {
  const DAY = 86_400_000;
  const codeId = 'ABCDEFGHJKLM';
  const subId = 'stu_c1';

  const codeDoc = (over = {}) => ({
    id: codeId, code: codeId, kind: 'subscription', courseId: 'c1', courseTitle: 'كورس',
    durationDays: 30, status: 'unused', note: 'دفعة تجريبية', expiresAt: null,
    createdBy: 'admin1', usedBy: null, usedByName: null, usedAt: null, subscriptionId: null, ...over,
  });
  const codeSub = (over = {}) => ({
    id: subId, uid: 'stu', userName: 'أحمد', userPhone: '01012345678', courseId: 'c1',
    courseTitle: 'كورس', status: 'active', startAt: serverTimestamp(),
    endAt: Timestamp.fromMillis(Date.now() + 30 * DAY), source: 'code', paymentRequestId: null,
    redeemCodeId: codeId, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
  });
  const codeUse = (over = {}) => ({
    status: 'used', usedBy: 'stu', usedByName: 'أحمد', usedAt: serverTimestamp(),
    subscriptionId: subId, ...over,
  });

  /** يعيد الحالة إلى كود غير مستخدم ويضبط الاشتراك كما نشاء */
  async function reset({ code = {}, sub = 'base', extraUsers = {} } = {}) {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, `codes/${codeId}`), codeDoc(code));
      if (sub === 'base') {
        await setDoc(doc(db, `subscriptions/${subId}`), { id: subId, uid: 'stu', courseId: 'c1', status: 'active', startAt: now(), endAt: inDays(30) });
      } else if (sub === 'none') {
        await deleteDoc(doc(db, `subscriptions/${subId}`));
      } else if (sub && typeof sub === 'object') {
        await setDoc(doc(db, `subscriptions/${subId}`), sub);
      }
      for (const [path, data] of Object.entries(extraUsers)) await setDoc(doc(db, path), data);
    });
  }

  it('الأدمن ينشئ كود تفعيل', async () => {
    await reset();
    await assertSucceeds(setDoc(doc(db('admin1'), `codes/${codeId}`), codeDoc()));
  });
  it('الطالب لا يقرأ قائمة الأكواد (list)', async () => {
    await reset();
    await assertFails(getDocs(collection(db('stu'), 'codes')));
  });
  it('الطالب يقرأ كوداً واحداً بالمعرّف (get)', async () => {
    await reset();
    await assertSucceeds(getDoc(doc(db('stu'), `codes/${codeId}`)));
  });
  it('الطالب لا يستهلك الكود بدون إنشاء اشتراك', async () => {
    await reset();
    await assertFails(updateDoc(doc(db('stu'), `codes/${codeId}`), codeUse()));
  });
  it('batch واحد: اشتراك + استهلاك الكود (ينجح)', async () => {
    await reset({ sub: 'none' });
    const d = db('stu');
    const batch = writeBatch(d);
    batch.set(doc(d, `subscriptions/${subId}`), codeSub());
    batch.update(doc(d, `codes/${codeId}`), codeUse());
    await assertSucceeds(batch.commit());
  });
  it('نفس الكود لا يُستعمل لطالب آخر', async () => {
    await reset({ code: { status: 'used', usedBy: 'stu', usedByName: 'أحمد', subscriptionId: subId } });
    await assertFails(updateDoc(doc(db('other'), `codes/${codeId}`), codeUse({ usedBy: 'other', usedByName: 'سارة', subscriptionId: 'other_c1' })));
  });
  it('اشتراك بكود غير مستهلك يُرفض', async () => {
    await reset({ sub: 'none' });
    await assertFails(setDoc(doc(db('stu'), `subscriptions/${subId}`), codeSub()));
  });
  it('زيادة المدة (400 يوم بكود 30 يوم) تُرفض', async () => {
    await reset({ sub: 'none' });
    const d = db('stu');
    const batch = writeBatch(d);
    batch.set(doc(d, `subscriptions/${subId}`), codeSub({ endAt: Timestamp.fromMillis(Date.now() + 400 * DAY) }));
    batch.update(doc(d, `codes/${codeId}`), codeUse());
    await assertFails(batch.commit());
  });
  it('كود منتهي الصلاحية يُرفض', async () => {
    await reset({ sub: 'none', code: { expiresAt: Timestamp.fromMillis(Date.now() - DAY) } });
    const d = db('stu');
    const batch = writeBatch(d);
    batch.set(doc(d, `subscriptions/${subId}`), codeSub());
    batch.update(doc(d, `codes/${codeId}`), codeUse());
    await assertFails(batch.commit());
  });
  it('كود كورس لا يفتح كورساً آخر', async () => {
    await reset({ sub: 'none' });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'courses/c2'), { id: 'c2', title: 'كورس تاني', published: true, price: 300 });
    });
    const d = db('stu');
    const batch = writeBatch(d);
    batch.set(doc(d, 'subscriptions/stu_c2'), codeSub({ id: 'stu_c2', courseId: 'c2', courseTitle: 'كورس تاني' }));
    batch.update(doc(d, `codes/${codeId}`), codeUse({ subscriptionId: 'stu_c2' }));
    await assertFails(batch.commit());
  });
  it('تمديد اشتراك نشط بمدة الكود ينجح', async () => {
    const base = Date.now();
    const oldStart = base - 20 * DAY;
    const oldEnd = base + 5 * DAY;
    await reset({
      sub: {
        ...codeSub({
          endAt: Timestamp.fromMillis(oldEnd), startAt: Timestamp.fromMillis(oldStart),
          createdAt: Timestamp.fromMillis(oldStart), redeemCodeId: null, source: 'manual',
        }),
      },
    });
    const d = db('stu');
    const batch = writeBatch(d);
    batch.set(doc(d, `subscriptions/${subId}`), codeSub({
      startAt: Timestamp.fromMillis(oldStart), createdAt: Timestamp.fromMillis(oldStart),
      endAt: Timestamp.fromMillis(oldEnd + 30 * DAY),
    }));
    batch.update(doc(d, `codes/${codeId}`), codeUse());
    await assertSucceeds(batch.commit());
  });
  it('الأدمن يفعّل اشتراكاً يدوياً بلا كود', async () => {
    await reset();
    await assertSucceeds(setDoc(doc(db('admin1'), `subscriptions/${subId}`), { ...codeSub(), source: 'manual', redeemCodeId: null }));
  });
  it('الاشتراك المنتهي يبدأ من الآن بمدة الكود', async () => {
    const base = Date.now();
    const oldCreated = base - 40 * DAY;
    await reset({
      sub: {
        ...codeSub({
          endAt: Timestamp.fromMillis(base - 10 * DAY), startAt: Timestamp.fromMillis(oldCreated),
          createdAt: Timestamp.fromMillis(oldCreated), redeemCodeId: null, source: 'manual',
        }),
      },
    });
    const d = db('stu');
    const batch = writeBatch(d);
    batch.set(doc(d, `subscriptions/${subId}`), codeSub({
      startAt: serverTimestamp(), endAt: Timestamp.fromMillis(base + 30 * DAY),
      createdAt: Timestamp.fromMillis(oldCreated),
    }));
    batch.update(doc(d, `codes/${codeId}`), codeUse());
    await assertSucceeds(batch.commit());
  });
});
