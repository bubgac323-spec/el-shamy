/**
 * البند 5: عنوان تبويب المتصفح.
 * يثبت أن أي إعدادات قديمة فيها «فيزياء» تُصلَح عند القراءة،
 * وأن العنوان لا يحتوي مادة ثابتة من القالب.
 * التشغيل: npm run test:settings
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_SETTINGS, migrateLegacySettings } from '../src/lib/defaults.ts';

let failed = 0;
function test(name, fn) {
  try { fn(); console.log(`  ✅ ${name}`); }
  catch (e) { failed += 1; console.log(`  ❌ ${name} — ${e.message}`); }
}

console.log('\n▶ إصلاح الإعدادات القديمة (فيزياء → اللغة الإنجليزية)');

// القيم الافتراضية القديمة بالحرف كما كانت مخزّنة
const legacyStored = {
  ...DEFAULT_SETTINGS,
  teacherTitle: 'مدرّس الفيزياء للثانوية العامة',
  subject: 'الفيزياء',
  heroTitle: 'الفيزياء ببساطة.. مع مستر رامي الشامي',
  bio: 'مدرّس الفيزياء للثانوية العامة بخبرة تتجاوز 12 عاماً.',
  heroBadge: 'منصة الشامي لتعليم الفيزياء',
  aboutTitle: 'عن مستر رامي الشامي — الفيزياء',
};

test('المادة القديمة «الفيزياء» تُستبدل', () => {
  const out = migrateLegacySettings(legacyStored);
  assert.equal(out.subject, 'اللغة الإنجليزية');
});

test('المسمّى الوظيفي القديم يُستبدل', () => {
  const out = migrateLegacySettings(legacyStored);
  assert.ok(!out.teacherTitle.includes('فيزياء'), `بقي: ${out.teacherTitle}`);
});

test('العنوان الرئيسي والسيرة يُستبدلان', () => {
  const out = migrateLegacySettings(legacyStored);
  assert.ok(!out.heroTitle.includes('فيزياء'));
  assert.ok(!out.bio.includes('فيزياء'));
});

test('شارة الهيرو وعنوان «عن المستر» يُستبدلان', () => {
  const out = migrateLegacySettings(legacyStored);
  assert.ok(!out.heroBadge.includes('فيزياء'), `بقي: ${out.heroBadge}`);
  assert.ok(!out.aboutTitle.includes('فيزياء'), `بقي: ${out.aboutTitle}`);
});

test('لا تبقى كلمة «فيزياء» في أي حقل نصي بعد الترحيل', () => {
  const out = migrateLegacySettings(legacyStored);
  const offenders = Object.entries(out)
    .filter(([, v]) => typeof v === 'string' && v.includes('فيزياء'))
    .map(([k]) => k);
  assert.deepEqual(offenders, []);
});

test('نص كتبه المستر بنفسه (مختلف عن القديم) يُحوَّل ولا يُدهس', () => {
  const out = migrateLegacySettings({ ...legacyStored, subject: 'فيزياء الصف الثالث' });
  // النص الحر يُستبدل بالكلمة المناسبة داخل السياق، وباقي النص يبقى كما كتبه المستر
  assert.ok(!out.subject.includes('فيزياء'), `بقي: ${out.subject}`);
  assert.ok(out.subject.includes('الصف الثالث'), `فُقد نص المستر: ${out.subject}`);
  assert.equal(out.subject, 'لغة إنجليزية الصف الثالث');
});

test('قيم المستر الصحيحة لا تُلمس', () => {
  const mine = { ...DEFAULT_SETTINGS, subject: 'اللغة الإنجليزية', heroTitle: 'الإنجليزية ببساطة' };
  assert.deepEqual(migrateLegacySettings(mine), mine);
});

console.log('\n▶ قالب عنوان التبويب');
const homeSrc = readFileSync(new URL('../src/pages/public/HomePage.tsx', import.meta.url), 'utf8');
test('القالب لا يحتوي مادة ثابتة «دروس … للثانوية العامة»', () => {
  assert.ok(!/دروس \$\{current\.subject\}/.test(homeSrc), 'لا يزال القالب يكتب «دروس <المادة>»');
  assert.ok(!homeSrc.includes('الفيزياء'), 'القالب يذكر الفيزياء');
});
test('العنوان مبني على إعدادات المنصة', () => {
  assert.ok(homeSrc.includes('current.subject'), 'العنوان لا يستخدم المادة من الإعدادات');
});

console.log(`\n${'─'.repeat(60)}`);
if (failed) { console.log(`❌ ${failed} فشل`); process.exitCode = 1; }
else console.log('✅ كل اختبارات الإعدادات نجحت');
