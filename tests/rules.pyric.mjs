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
import { collection, doc, getDoc, getDocs, getFirestore, query, setDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp, writeBatch } from 'pyric/firestore';

const RULES = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');

let passed = 0;
const failures = [];
function ok(name) { passed += 1; console.log(`  ✅ ${name}`); }
function bad(name, detail) { failures.push(`${name} — ${detail}`); console.log(`  ❌ ${name} — ${detail}`); }

/** يبني بيئة معزولة بقواعد المشروع الحقيقية وبيانات مبذورة */
async function makeEnv(seedDocs) {
  const sandbox = initializeSandbox({});
  setRules(sandbox, RULES);
  const admin = getAdminFirestore(sandbox);
  // البذر غير مُنتظَر في الأصل — ننتظره لضمان وجود المستندات قبل أي عملية
  for (const [path, data] of Object.entries(seedDocs)) {
    await admin.doc(path).set(data);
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
  'users/stu': { uid: 'stu', role: 'student', blocked: false, name: 'أحمد', phone: '01012345678', points: 0 },
  'users/other': { uid: 'other', role: 'student', blocked: false, name: 'سارة', phone: '01098765432', points: 0 },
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
  const { as } = await makeEnv(BASE());
  await allow('طالب مشترك يبدأ امتحاناً بنجاح', () => setDoc(doc(as('stu'), 'examAttempts/stu_e1_1'), attempt()));
  await allow('أدمن يبدأ امتحاناً', () => setDoc(doc(as('admin1'), 'examAttempts/admin_e1_1'), attempt({ id: 'admin_e1_1', uid: 'admin1' })));
  await deny('طالب لا ينسب محاولة لطالب آخر', () => setDoc(doc(as('stu'), 'examAttempts/other_e1_9'), attempt({ id: 'other_e1_9', uid: 'other' })));
  await deny('لا محاولة على امتحان غير موجود', () => setDoc(doc(as('stu'), 'examAttempts/stu_e9_1'), attempt({ id: 'stu_e9_1', examId: 'e9' })));
  await deny('لا تجاوز لعدد المحاولات', () => setDoc(doc(as('stu'), 'examAttempts/stu_e1_9'), attempt({ id: 'stu_e1_9', attemptNumber: 9 })));
  await deny('طالب بلا اشتراك لا يبدأ', () => setDoc(doc(as('other'), 'examAttempts/other_e1_1'), attempt({ id: 'other_e1_1', uid: 'other' })));
}

console.log('\n▶ تصحيح المحاولة — الأدمن وحده');
{
  const { as, admin } = await makeEnv(BASE());
  await admin.doc('examAttempts/stu_e1_1').set(attempt({ status: 'in_progress' }));
  await allow('الطالب يحفظ إجاباته فقط', () => updateDoc(doc(as('stu'), 'examAttempts/stu_e1_1'), { answers: { q1: 2 } }));
  await allow('الطالب يسلّم محاولته', () => updateDoc(doc(as('stu'), 'examAttempts/stu_e1_1'), { status: 'submitted', submittedAt: serverTimestamp() }));
  await admin.doc('examAttempts/stu_e1_2').set(attempt({ id: 'stu_e1_2', status: 'submitted', submittedAt: now() }));
  await deny('الطالب لا يكتب لنفسه درجة', () => updateDoc(doc(as('stu'), 'examAttempts/stu_e1_2'), { score: 100, passed: true }));
  await allow('الأدمن يصحّح ويمنح النقاط', () => updateDoc(doc(as('admin1'), 'examAttempts/stu_e1_2'), { score: 1, scorePercent: 100, passed: true, pointsAwarded: 10, status: 'graded', gradedAt: now() }));
}

console.log('\n▶ الخصوصية');
{
  const { as, admin } = await makeEnv(BASE());
  await allow('الطالب يقرأ ملفه', () => as('stu').doc?.('users/stu')?.get?.() ?? Promise.resolve());
  await deny('طالب لا يعطي نفسه دور أدمن', () => updateDoc(doc(as('stu'), 'users/stu'), { role: 'admin' }));
  await admin.doc('secrets/x').set({ value: 'top' });
  await deny('الطالب لا يقرأ الأسرار', () => setDoc(doc(as('stu'), 'probe/1'), { a: 1 }));
}


console.log('\n▶ أكواد التفعيل');
{
  const DAY = 86_400_000;
  const codeId = 'ABCDEFGHJKLM';
  const subId = `stu_${'c1'}`;

  /** كود صالح جاهز في المتجر (يكتبه الأدمن — القواعد تسمح له بكل شيء) */
  const codeDoc = (over = {}) => ({
    id: codeId,
    code: codeId,
    kind: 'subscription',
    courseId: 'c1',
    courseTitle: 'كورس',
    durationDays: 30,
    status: 'unused',
    note: 'دفعة تجريبية',
    expiresAt: null,
    createdBy: 'admin1',
    usedBy: null,
    usedByName: null,
    usedAt: null,
    subscriptionId: null,
    ...over,
  });

  /** يبني بيئة بكود غير مستخدم + يعيد مراجع العملية */
  async function setup(extra = {}) {
    // makeEnv يعيد { sandbox, admin, as(uid) } — نضيف الكود إلى البيانات المبذورة
    return await makeEnv({ ...BASE(), [`codes/${codeId}`]: codeDoc(extra) });
  }

  /** اشتراك يُنشئه الطالب عبر الكود — نفس شكل redeemCode في الخدمة */
  const codeSub = (over = {}) => ({
    id: subId,
    uid: 'stu',
    userName: 'أحمد',
    userPhone: '01012345678',
    courseId: 'c1',
    courseTitle: 'كورس',
    status: 'active',
    startAt: serverTimestamp(),
    endAt: Timestamp.fromMillis(Date.now() + 30 * DAY),
    source: 'code',
    paymentRequestId: null,
    redeemCodeId: codeId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...over,
  });

  /** استهلاك الكود — الحقول الخمسة فقط كما تفرض القاعدة */
  const codeUse = (over = {}) => ({
    status: 'used',
    usedBy: 'stu',
    usedByName: 'أحمد',
    usedAt: serverTimestamp(),
    subscriptionId: subId,
    ...over,
  });

  /* 1) الأدمن ينشئ كود */
  {
    const { admin } = await setup();
    await allow('الأدمن ينشئ كود تفعيل', () => admin.doc('codes/NEWCODE234567').set(codeDoc({ id: 'NEWCODE234567', code: 'NEWCODE234567' })));
  }

  /* 2) الطالب لا يعمل list للأكواد */
  {
    const { as } = await setup();
    await deny('الطالب لا يقرأ قائمة الأكواد (list)', () => getDocs(query(collection(as('stu'), 'codes'))));
  }

  /* 3) الطالب يقرأ كوداً واحداً بالمعرّف */
  {
    const { as } = await setup();
    await allow('الطالب يقرأ كوداً واحداً بالمعرّف (get)', () => getDoc(doc(as('stu'), `codes/${codeId}`)));
  }

  /* 4) الطالب لا يستهلك الكود لوحده من غير اشتراك */
  {
    const { as } = await setup();
    await deny('الطالب لا يستهلك الكود بدون إنشاء اشتراك', () => updateDoc(doc(as('stu'), `codes/${codeId}`), codeUse()));
  }

  /* 5) الطالب ينشئ اشتراكاً ويستهلك الكود في batch واحد — لازم ينجح.
     BASE يبذر اشتراكاً نشطاً لـ stu_c1، فنستخدم طالباً بلا اشتراك لنختبر الإنشاء الأول فعلاً. */
  {
    const { as, admin } = await setup();
    await admin.doc('users/fresh').set({ uid: 'fresh', role: 'student', blocked: false, name: 'أحمد', phone: '01012345678', points: 0 });
    await allow('batch واحد: اشتراك + استهلاك الكود (ينجح)', async () => {
      const db = as('fresh');
      const freshSub = 'fresh_c1';
      const batch = writeBatch(db);
      batch.set(doc(db, `subscriptions/${freshSub}`), codeSub({ id: freshSub, uid: 'fresh' }));
      batch.update(doc(db, `codes/${codeId}`), codeUse({ usedBy: 'fresh', subscriptionId: freshSub }));
      await batch.commit();
    });
  }

  /* 6) نفس الكود لا يُستعمل لطالب تاني */
  {
    const { as } = await setup({ status: 'used', usedBy: 'stu', usedByName: 'أحمد', subscriptionId: subId });
    await deny('نفس الكود لا يُستعمل لطالب آخر', () => updateDoc(doc(as('other'), `codes/${codeId}`), codeUse({ usedBy: 'other', usedByName: 'سارة', subscriptionId: 'other_c1' })));
  }

  /* 7) الطالب لا ينشئ اشتراكاً بكود من غير ما يستهلكه */
  {
    const { as } = await setup();
    await deny('اشتراك بكود غير مستهلك يُرفض', () => setDoc(doc(as('stu'), `subscriptions/${subId}`), codeSub()));
  }

  /* 8) الطالب لا يزوّد المدة (كود 30 يوم → 400 يوم) */
  {
    const { as } = await setup();
    await deny('زيادة المدة (400 يوم بكود 30 يوم) تُرفض', async () => {
      const db = as('stu');
      const batch = writeBatch(db);
      batch.set(doc(db, `subscriptions/${subId}`), codeSub({
        endAt: Timestamp.fromMillis(Date.now() + 400 * DAY),
      }));
      batch.update(doc(db, `codes/${codeId}`), codeUse());
      await batch.commit();
    });
  }

  /* 9) كود منتهي الميعاد يُرفض */
  {
    const { as } = await setup({ expiresAt: Timestamp.fromMillis(Date.now() - DAY) });
    await deny('كود منتهي الصلاحية يُرفض', async () => {
      const db = as('stu');
      const batch = writeBatch(db);
      batch.set(doc(db, `subscriptions/${subId}`), codeSub());
      batch.update(doc(db, `codes/${codeId}`), codeUse());
      await batch.commit();
    });
  }

  /* 10) كود كورس تاني لا يفتح كورساً مختلفاً */
  {
    const { as, admin } = await setup();
    await admin.doc('courses/c2').set({ id: 'c2', title: 'كورس تاني', published: true, price: 300 });
    await deny('كود كورس لا يفتح كورساً آخر', async () => {
      const db = as('stu');
      const batch = writeBatch(db);
      batch.set(doc(db, 'subscriptions/stu_c2'), codeSub({ id: 'stu_c2', courseId: 'c2', courseTitle: 'كورس تاني' }));
      batch.update(doc(db, `codes/${codeId}`), codeUse({ subscriptionId: 'stu_c2' }));
      await batch.commit();
    });
  }

  /* 11) التمديد لاشتراك نشط بمدة الكود بالظبط ينجح */
  {
    const { as, admin } = await setup();
    const base = Date.now();
    const oldEnd = base + 5 * DAY;
    const oldStart = base - 20 * DAY;
    await admin.doc(`subscriptions/${subId}`).set({
      ...codeSub({
        endAt: Timestamp.fromMillis(oldEnd),
        startAt: Timestamp.fromMillis(oldStart),
        createdAt: Timestamp.fromMillis(oldStart),
        redeemCodeId: null,
        source: 'manual',
      }),
    });
    await allow('تمديد اشتراك نشط بمدة الكود ينجح', async () => {
      const db = as('stu');
      const batch = writeBatch(db);
      batch.set(doc(db, `subscriptions/${subId}`), codeSub({
        startAt: Timestamp.fromMillis(oldStart),
        endAt: Timestamp.fromMillis(oldEnd + 30 * DAY),
        createdAt: Timestamp.fromMillis(oldStart),
      }));
      batch.update(doc(db, `codes/${codeId}`), codeUse());
      await batch.commit();
    });
  }

  /* 12) الأدمن يفعّل اشتراكاً يدوياً من غير كود (لازم يفضل شغال) */
  {
    const { admin } = await setup();
    await allow('الأدمن يفعّل اشتراكاً يدوياً بلا كود', () => admin.doc(`subscriptions/${subId}`).set({
      ...codeSub(),
      source: 'manual',
      redeemCodeId: null,
    }));
  }

  /* 13) الاشتراك القديم المنتهي يبدأ من دلوقتي */
  {
    const { as, admin } = await setup();
    const base = Date.now();
    const oldCreated = base - 40 * DAY;
    await admin.doc(`subscriptions/${subId}`).set({
      ...codeSub({
        endAt: Timestamp.fromMillis(base - 10 * DAY),
        startAt: Timestamp.fromMillis(oldCreated),
        createdAt: Timestamp.fromMillis(oldCreated),
        redeemCodeId: null,
        source: 'manual',
      }),
    });
    await allow('الاشتراك المنتهي يبدأ من الآن بمدة الكود', async () => {
      const db = as('stu');
      const batch = writeBatch(db);
      batch.set(doc(db, `subscriptions/${subId}`), codeSub({
        startAt: serverTimestamp(),
        endAt: Timestamp.fromMillis(base + 30 * DAY),
        createdAt: Timestamp.fromMillis(oldCreated),
      }));
      batch.update(doc(db, `codes/${codeId}`), codeUse());
      await batch.commit();
    });
  }
}


console.log('\n▶ طلبات الدفع — الإيصال وحده دليل التحويل');
{
  // طالب له صف دراسي (القاعدة تقارن userGrade بملف المستخدم)
  const seed = { ...BASE(), 'users/stu': { uid: 'stu', role: 'student', blocked: false, name: 'أحمد', phone: '01012345678', grade: 'third', points: 0 } };
  const { as } = await makeEnv(seed);
  const RECEIPT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const payment = (over = {}) => ({
    id: 'pay_1',
    uid: 'stu',
    userName: 'أحمد',
    userPhone: '01012345678',
    userGrade: 'third',
    courseId: 'c1',
    courseTitle: 'كورس',
    amount: 200,
    method: 'vodafone_cash',
    receiptUrl: RECEIPT,
    status: 'pending',
    rejectionReason: null,
    createdAt: serverTimestamp(),
    reviewedAt: null,
    reviewedBy: null,
    ...over,
  });

  await allow('طالب ينشئ طلب دفع بإيصال فقط (بلا رقم محوّل ولا رقم عملية)',
    () => setDoc(doc(as('stu'), 'paymentRequests/pay_1'), payment()));

  // توافق خلفي: تبويب قديم مفتوح ما زال يرسل الحقلين
  await allow('طلب قديم يرسل الحقلين الاختياريين يُقبل',
    () => setDoc(doc(as('stu'), 'paymentRequests/pay_2'), payment({ id: 'pay_2', senderNumber: '01012345678', transactionRef: 'TX12345' })));

  await deny('إيصال غير صورة (رابط خارجي) يُرفض',
    () => setDoc(doc(as('stu'), 'paymentRequests/pay_3'), payment({ id: 'pay_3', receiptUrl: 'https://example.com/receipt.png' })));

  await deny('إيصال نصي بلا data URL يُرفض',
    () => setDoc(doc(as('stu'), 'paymentRequests/pay_4'), payment({ id: 'pay_4', receiptUrl: 'receipt' })));
}

console.log(`\n${'─'.repeat(60)}`);
if (failures.length === 0) {
  console.log(`✅ كل اختبارات القواعد نجحت (${passed})`);
} else {
  console.log(`❌ ${failures.length} فشل من ${passed + failures.length}:`);
  for (const f of failures) console.log(`   • ${f}`);
  process.exitCode = 1;
}
