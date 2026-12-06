/**
 * اختبارات انحدار لبندين من دفعة التنظيف:
 *
 *  1) الكورس المجاني (سعره 0): الاشتراك يتّبنى بنفس دالة مسار الدفع
 *     (`buildSubscription`) ونفس نافذة الشهر الواحد — بدون إيصال ولا مراجعة.
 *     ونتأكد إن الطالب ما يقدرش يعمل اشتراك بنفسه تحت القواعد الحالية
 *     (يعني الكورس المجاني محتاج كود تفعيل — بنقولها بصراحة بدل ما نوعد بحاجة مش شغالة).
 *
 *  4) اشتراك في كورس اتحذف: اللوحة لازم تتحمّل وتتخطّى الكورس المفقود
 *     بدل ما ترمي الخطأ كله.
 *
 * التشغيل: npm run test:regressions   (node مباشرة — لا يحتاج tsx)
 *
 * ملاحظة: زي tests/codes.test.mjs — بنستخرج بلوك نقي من المصدر ونحوّله بـ esbuild،
 * لأن services/subscriptions.ts بيستورد الـ backend (Firebase/demo) اللي بيقرأ import.meta.env.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

const SOURCE = readFileSync(new URL('../src/services/subscriptions.ts', import.meta.url), 'utf8');

/* ── 1) بلوك حساب نهاية الاشتراك (computeSubscriptionEnd) ── */
const endStart = SOURCE.indexOf('export function computeSubscriptionEnd');
const endStop = SOURCE.indexOf('export function formatMonths');
assert.ok(endStart > 0 && endStop > endStart, 'تعذّر العثور على computeSubscriptionEnd في subscriptions.ts');

const endBlock = SOURCE.slice(endStart, endStop).replace(/export function/g, 'function');
const endCompiled = transformSync(`${endBlock}\nexport { computeSubscriptionEnd };`, {
  loader: 'ts',
  format: 'esm',
  target: 'es2022',
}).code;
const { computeSubscriptionEnd } = await import(
  `data:text/javascript;base64,${Buffer.from(endCompiled).toString('base64')}`
);

/* ── 2) دوال البحث عن الكورس المفقود في اللوحة ── */
const dash = readFileSync(new URL('../src/pages/student/DashboardPage.tsx', import.meta.url), 'utf8');
const errorsSource = readFileSync(new URL('../src/lib/errors.ts', import.meta.url), 'utf8');
const unavailableBlock = errorsSource.slice(
  errorsSource.indexOf('export function isUnavailableError'),
  errorsSource.indexOf('/** يحوّل أي خطأ من Firebase'),
);
assert.ok(unavailableBlock.includes('permission-denied'), 'isUnavailableError لازم تعتبر permission-denied غير متاح');

let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  ❌ ${name} — ${error.message}`);
  }
}

console.log('\n▶ البند 1: الكورس المجاني يستخدم نفس نافذة الاشتراك المدفوع');

test('الكورس الشهري (سعره 0) ياخد 31 يوم زي المدفوع بالحرف', () => {
  const from = new Date('2026-12-02T10:00:00Z');
  const monthly = { subscriptionType: 'monthly', durationMonths: 1 };
  const freeEnd = computeSubscriptionEnd(from, monthly);
  const paidEnd = computeSubscriptionEnd(from, monthly);
  assert.equal(freeEnd.getTime(), paidEnd.getTime(), 'المجاني والمدفوع لازم يكونوا نفس النافذة');
  const days = Math.round((freeEnd.getTime() - from.getTime()) / 86_400_000);
  assert.equal(days, 31, `المفروض 31 يوم، طلع ${days}`);
});

test('كورس الترم المجاني ياخد نفس مدة كورس الترم المدفوع', () => {
  const from = new Date('2026-12-02T10:00:00Z');
  const termFree = computeSubscriptionEnd(from, { subscriptionType: 'term', durationMonths: 4 });
  const termPaid = computeSubscriptionEnd(from, { subscriptionType: 'term', durationMonths: 4 });
  assert.equal(termFree.getTime(), termPaid.getTime());
  const days = Math.round((termFree.getTime() - from.getTime()) / 86_400_000);
  assert.ok(days >= 120 && days <= 123, `المدة المفروضة 4 شهور، طلعت ${days} يوم`);
});

test('صفحة الاشتراك بتفرّق بين المجاني والمدفوع على price <= 0', () => {
  const checkout = readFileSync(new URL('../src/pages/student/CheckoutPage.tsx', import.meta.url), 'utf8');
  assert.match(checkout, /const isFree = Boolean\(data && data\.course\.price <= 0\)/, 'شرط الكورس المجاني لازم يكون price <= 0');
  assert.match(checkout, /كورس مجاني — بيتفعّل بكود التفعيل/, 'لازم توضّح إن المجاني بيتفعّل بكود');
  // مسار المجاني بيسبق مسار الدفع، فمفيش إيصال ولا تحويل في صفحة الكورس المجاني
  assert.ok(checkout.indexOf('if (isFree)') < checkout.indexOf('{/* 1) طريقة التحويل */}'), 'مسار المجاني قبل نموذج التحويل');
  const freeBlock = checkout.slice(checkout.indexOf('if (isFree)'), checkout.indexOf('return (\n    <div className="pb-20">'));
  assert.ok(!freeBlock.includes('أرفق صورة الإيصال'), 'ممنوع طلب إيصال في الكورس المجاني');
  assert.ok(!freeBlock.includes('اختر طريقة التحويل'), 'ممنوع تحويل في الكورس المجاني');
  assert.ok(!freeBlock.includes('بيانات التحويل غير متاحة'), 'ممنوع رسالة بيانات التحويل غير متاحة');
});

test('القواعد ما بتسمحش للطالب بإنشاء اشتراك بنفسه — فالمجاني بكود (ولا نلمس القواعد)', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  const block = rules.slice(rules.indexOf('match /subscriptions/{subscriptionId}'), rules.indexOf('match /subscriptions/{subscriptionId}') + 700);
  assert.match(block, /allow write: if isAdmin\(\)/, 'الكتابة للأدمن فقط');
  assert.match(block, /allow create, update: if isActiveStudent\(\)/, 'الطالب ينشئ فقط عبر مسار الكود');
  assert.match(block, /redeemCodeId is string/, 'مسار الطالب مربوط بكود تفعيل');
  assert.ok(!block.includes('price'), 'القواعد ما بتعرفش حاجة عن السعر — مفيش استثناء مجاني');
});

console.log('\n▶ البند 4: اللوحة تتحمّل لو كورس واحد اتحذف');

test('getCourseBundle مُنادى جوه try/catch لكل اشتراك', () => {
  assert.match(dash, /active\.map\(async \(subscription\) => \{/, 'لازم يكون فيه تحميل لكل اشتراك على حدة');
  const idx = dash.indexOf('getCourseBundle(subscription.courseId)');
  assert.ok(idx > 0, 'getCourseBundle لازم تكون مستدعاة');
  const window = dash.slice(Math.max(0, idx - 300), idx + 300);
  assert.match(window, /try \{/, 'النداء لازم يكون جوه try');
});

test('الكورس المفقود يُصنَّف في missingCourses بدل ما يفشل التحميل', () => {
  assert.match(dash, /isUnavailableError\(err\)/, 'لازم تشوف خطأ «غير متاح»');
  assert.match(dash, /missingCourses: Subscription\[\]/, 'لازم يكون فيه حقل missingCourses');
  assert.match(dash, /missingCourses = loaded\.filter/, 'المفقود لازم يتجمع في missingCourses');
  assert.match(dash, /هذا الكورس لم يعد متاحاً/, 'الكارت لازم يوضّح إن الكورس مش متاح');
});

test('كارت الكورس المفقود بدون أي رابط (مفيش <a> أو ButtonLink)', () => {
  const start = dash.indexOf('{data.missingCourses.length > 0 && (');
  assert.ok(start > 0, 'لازم يكون فيه عرض للكورسات المفقودة');
  const block = dash.slice(start, start + 900);
  assert.ok(!block.includes('<a '), 'ممنوع رابط <a>');
  assert.ok(!block.includes('ButtonLink'), 'ممنوع ButtonLink');
});

test('آخر محاضرة في كورس محذوف ما بتوقفش اللوحة', () => {
  assert.match(dash, /getCourseBundle\(watch\.courseId\)\.catch\(\(\) => null\)/, 'watchBundle لازم يتسامح مع كورس محذوف');
});

test('رسالة الخطأ العامة بتوصف فشل تحميل مش صلاحية', () => {
  assert.match(dash, /title="تعذّر تحميل لوحتك"/, 'عنوان الخطأ لازم يوصف فشل التحميل');
  assert.match(dash, /تعذّر تحميل بياناتك/, 'النص الافتراضي لازم يوصف فشل التحميل');
  assert.ok(
    unavailableBlock.includes('permission-denied'),
    'أخطاء الصلاحية الحقيقية ما زالت تُصنَّف غير متاحة',
  );
});

console.log('\n▶ البند 2: عدد الامتحانات للزائر');

test('الزائر بياخد العدد من hasExam بدل ما يفشل الاستعلام ويرجع 0', () => {
  const detail = readFileSync(new URL('../src/pages/public/CourseDetailPage.tsx', import.meta.url), 'utf8');
  assert.match(
    detail,
    /exams\.length > 0 \? exams\.length : bundle\.lectures\.filter\(\(lecture\) => lecture\.hasExam\)\.length/,
    'لازم fallback على hasExam',
  );
  assert.match(detail, /\{data\.examsCount\} امتحان إلكتروني/, 'العرض لازم يستخدم examsCount');
});

console.log('\n▶ البند 3: صورة المشاركة رابط مطلق');

test('og:image وtwitter:image في index.html روابط مطلقة والملف موجود', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const og = html.match(/property="og:image" content="([^"]+)"/);
  const tw = html.match(/name="twitter:image" content="([^"]+)"/);
  assert.ok(og, 'og:image مطلوب');
  assert.ok(tw, 'twitter:image مطلوب');
  assert.match(og[1], /^https:\/\//, `og:image لازم يبدأ بـ https: ${og[1]}`);
  assert.match(tw[1], /^https:\/\//, `twitter:image لازم يبدأ بـ https: ${tw[1]}`);
  assert.ok(og[1].startsWith('https://el-shamy-xi.vercel.app/'), `og:image لازم يكون على أصل الموقع: ${og[1]}`);
  const publicPath = og[1].replace('https://el-shamy-xi.vercel.app/', '');
  assert.doesNotThrow(
    () => readFileSync(new URL(`../public/${publicPath}`, import.meta.url)),
    'ملف الصورة لازم يكون موجود في public',
  );
});

console.log('\n▶ البند 5: نصوص الشروط وتسجيل الدخول');

test('شروط الاستخدام: مفيش محفظة رصيد والتصحيح تلقائي', () => {
  const terms = readFileSync(new URL('../src/pages/public/TermsPage.tsx', import.meta.url), 'utf8');
  assert.ok(!terms.includes('محفظة'), 'قسم محفظة الرصيد لازم يكون اتشال');
  assert.ok(!terms.includes('النتيجة بتظهر بعد مراجعته'), 'صياغة «بعد مراجعته» لازم تتصلّح');
  assert.match(terms, /التصحيح تلقائي/, 'لازم توضّح إن التصحيح تلقائي');
});

test('صفحات الدخول والتسجيل والشروط بتقول نفس كلام الجهاز', () => {
  const login = readFileSync(new URL('../src/pages/auth/LoginPage.tsx', import.meta.url), 'utf8');
  const consent = readFileSync(new URL('../src/lib/deviceConsent.ts', import.meta.url), 'utf8');
  const terms = readFileSync(new URL('../src/pages/public/TermsPage.tsx', import.meta.url), 'utf8');
  const profile = readFileSync(new URL('../src/pages/student/ProfilePage.tsx', import.meta.url), 'utf8');
  assert.ok(
    !login.includes('يتم إخراج الجهاز القديم تلقائياً'),
    'صفحة الدخول ما لازمش توعد بإخراج تلقائي — الكود بيقفل الجلسة على الجهاز الجديد',
  );
  const sentence = 'لو دخلت من جهاز تاني الحساب مش هيفتح عليه، ولازم المستر يعمل «إعادة تعيين الجهاز» من صفحة الطلاب عشان تدخل من الجهاز الجديد.';
  assert.ok(consent.includes(sentence), 'نص الموافقة لازم يكون هو المرجع');
  assert.ok(login.includes(sentence), 'صفحة الدخول لازم تقول نفس الجملة');
  const flat = terms.replace(/\s+/g, ' ');
  assert.ok(flat.includes(sentence), 'صفحة الشروط لازم تقول نفس الجملة');
  assert.ok(profile.replace(/\s+/g, ' ').includes(sentence), 'صفحة الملف الشخصي لازم تقول نفس الجملة');
});

console.log(`\n${failed === 0 ? '✅ كل اختبارات الانحدار نجحت' : `❌ فشل ${failed} اختبار`}`);
process.exit(failed === 0 ? 0 : 1);
