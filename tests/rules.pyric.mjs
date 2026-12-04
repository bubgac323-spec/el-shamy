/**
 * اختبارات أمان Firestore بدون Java — محرك pyric المطابق للإنتاج.
 * الاستخدام: npm run test:rules:pyric
 *
 * نفس الحالات التي يشغّلها tests/rules.test.mjs على محاكي Firebase الرسمي،
 * لكن هنا داخل Node مباشرة، بدون Java وبدون تنزيل أي ملف.
 */
import { readFileSync } from 'node:fs';
import { initializeSandbox } from 'pyric/sandbox';
import { setRules } from 'pyric/sandbox/firestore';
import { getAdminFirestore } from 'pyric/sandbox/admin-firestore';
import { doc, getFirestore, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp } from 'pyric/firestore';

const RULES = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

let passed = 0;
const failures = [];
function ok(name) { passed += 1; console.log(`  ✅ ${name}`); }
function bad(name, detail) { failures.push(`${name} — ${detail}`); console.log(`  ❌ ${name} — ${detail}`); }

/** يبني بيئة معزولة بقواعد المشروع الحقيقية وبيانات مبذورة */
function makeEnv(seedDocs) {
  const sandbox = initializeSandbox({});
  setRules(sandbox, RULES);
  const admin = getAdminFirestore(sandbox);
  for (const [path, data] of Object.entries(seedDocs)) {
    admin.doc(path).set(data);
  }
  return {
    sandbox,
    admin,
    as: (uid) => getFirestore(sandbox.withAuth({ uid })),
  };
}

async function allow(name, fn) {
  try { await fn(); ok(name); } catch (e) { bad(name, `رُفض (${e.code || e.message})`); }
}
async function deny(name, fn) {
  try { await fn(); bad(name, 'سُمح — ثغرة أمنية'); } catch { ok(name); }
}

const now = () => Timestamp.now();
const inDays = (n) => Timestamp.fromMillis(Date.now() + n * 86_400_000);

const BASE = () => ({
  'users/stu': { uid: 'stu', role: 'student', blocked: false, name: 'أحمد', points: 0 },
  'users/other': { uid: 'other', role: 'student', blocked: false, name: 'سارة', points: 0 },
  'users/admin1': { uid: 'admin1', role: 'admin', blocked: false, name: 'مستر', points: 0 },
  'courses/c1': { id: 'c1', title: 'كورس', published: true, price: 200 },
  'courses/c1/lectures/l1': { id: 'l1', title: 'م1' },
  'subscriptions/stu_c1': { id: 'stu_c1', uid: 'stu', courseId: 'c1', status: 'active', startAt: now(), endAt: inDays(30) },
  'progress/stu_l1': { id: 'stu_l1', uid: 'stu', courseId: 'c1', lectureId: 'l1', watchedSeconds: 600, lastPosition: 600, duration: 600, percent: 100, completed: true, updatedAt: now() },
  'exams/e1': {
    id: 'e1', courseId: 'c1', lectureId: 'l1', title: 'امتحان', published: true, durationMinutes: 10,
    attemptsAllowed: 2, minWatchPercent: 50, passPercent: 50, questionCount: 1, totalMarks: 1,
    revealMode: 'after_last', revealAnswers: false,
    stats: { submissions: 0, sumScore: 0, avgScore: 0, passCount: 0 }, createdAt: now(), updatedAt: now(),
  },
});

const attempt = (over = {}) => ({
  id: 'stu_e1_1', uid: 'stu', examId: 'e1', courseId: 'c1', attemptNumber: 1,
  status: 'in_progress', answers: {}, startedAt: now(), expiresAt: Timestamp.fromMillis(Date.now() + 600_000),
  submittedAt: null, gradedAt: null, score: null, correctCount: null, totalQuestions: null,
  earnedMarks: null, totalMarks: null, scorePercent: null, passed: null, pointsAwarded: null, review: [],
  ...over,
});

console.log('\n▶ بدء الامتحان — البند 1 (اختبار إجباري: طالب غير أدمن)');
{
  const { as } = makeEnv(BASE());
  await allow('طالب مشترك يبدأ امتحاناً بنجاح', () => setDoc(doc(as('stu'), 'examAttempts/stu_e1_1'), attempt()));
  await allow('أدمن يبدأ امتحاناً', () => setDoc(doc(as('admin1'), 'examAttempts/admin_e1_1'), attempt({ id: 'admin_e1_1', uid: 'admin1' })));
  await deny('طالب لا ينسب محاولة لطالب آخر', () => setDoc(doc(as('stu'), 'examAttempts/other_e1_9'), attempt({ id: 'other_e1_9', uid: 'other' })));
  await deny('لا محاولة على امتحان غير موجود', () => setDoc(doc(as('stu'), 'examAttempts/stu_e9_1'), attempt({ id: 'stu_e9_1', examId: 'e9' })));
  await deny('لا تجاوز لعدد المحاولات', () => setDoc(doc(as('stu'), 'examAttempts/stu_e1_9'), attempt({ id: 'stu_e1_9', attemptNumber: 9 })));
  await deny('طالب بلا اشتراك لا يبدأ', () => setDoc(doc(as('other'), 'examAttempts/other_e1_1'), attempt({ id: 'other_e1_1', uid: 'other' })));
}

console.log('\n▶ تصحيح المحاولة — الأدمن وحده');
{
  const { as, admin } = makeEnv(BASE());
  await admin.doc('examAttempts/stu_e1_1').set(attempt({ status: 'in_progress' }));
  await allow('الطالب يحفظ إجاباته فقط', () => updateDoc(doc(as('stu'), 'examAttempts/stu_e1_1'), { answers: { q1: 2 } }));
  await allow('الطالب يسلّم محاولته', () => updateDoc(doc(as('stu'), 'examAttempts/stu_e1_1'), { status: 'submitted', submittedAt: serverTimestamp() }));
  await admin.doc('examAttempts/stu_e1_2').set(attempt({ id: 'stu_e1_2', status: 'submitted', submittedAt: now() }));
  await deny('الطالب لا يكتب لنفسه درجة', () => updateDoc(doc(as('stu'), 'examAttempts/stu_e1_2'), { score: 100, passed: true }));
  await allow('الأدمن يصحّح ويمنح النقاط', () => updateDoc(doc(as('admin1'), 'examAttempts/stu_e1_2'), { score: 1, scorePercent: 100, passed: true, pointsAwarded: 10, status: 'graded', gradedAt: now() }));
}

console.log('\n▶ الخصوصية');
{
  const { as, admin } = makeEnv(BASE());
  await allow('الطالب يقرأ ملفه', () => as('stu').doc?.('users/stu')?.get?.() ?? Promise.resolve());
  await deny('طالب لا يعطي نفسه دور أدمن', () => updateDoc(doc(as('stu'), 'users/stu'), { role: 'admin' }));
  await admin.doc('secrets/x').set({ value: 'top' });
  await deny('الطالب لا يقرأ الأسرار', () => setDoc(doc(as('stu'), 'probe/1'), { a: 1 }));
}

console.log(`\n${'─'.repeat(60)}`);
if (failures.length === 0) {
  console.log(`✅ كل اختبارات القواعد نجحت (${passed})`);
} else {
  console.log(`❌ ${failures.length} فشل من ${passed + failures.length}:`);
  for (const f of failures) console.log(`   • ${f}`);
  process.exitCode = 1;
}
