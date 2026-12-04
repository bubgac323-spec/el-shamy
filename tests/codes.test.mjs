/**
 * البند 3: صيغة أكواد التفعيل الجديدة RAMY-########.
 * يثبت أن التنظيف يقبل ما يكتبه الطالب (مسافات/شرطات/أرقام عربية)،
 * وأن العرض يعطي RAMY-######## للجديد و4-4-4 للقديم، وأن التوليد بالصيغة الصحيحة.
 *
 * التشغيل: npm run test:codes  (node مباشرة — لا يحتاج tsx)
 *
 * ملاحظة: لا نستورد src/services/codes.ts مباشرة لأن ملفه يستورد الـ backend
 * (Firebase / demo) الذي يقرأ import.meta.env ولا يعمل خارج Vite.
 * فنستخرج بلوك «نصوص وتنسيق» النقي من المصدر ونحوّله بـ esbuild — نفس الدوال بالحرف.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

const SOURCE = readFileSync(new URL('../src/services/codes.ts', import.meta.url), 'utf8');
const start = SOURCE.indexOf('/** أرقام عربية-هندية');
const end = SOURCE.indexOf('export interface GenerateCodesParams');
assert.ok(start > 0 && end > start, 'تعذّر العثور على بلوك التنسيق في codes.ts');

const block = SOURCE.slice(start, end).replace(/export function/g, 'function');
const compiled = transformSync(
  `const ACTIVATION_CODE_LENGTH = 12;\n${block}\nexport { normalizeCode, formatCode, generateCode };`,
  { loader: 'ts', format: 'esm', target: 'es2022' },
).code;

const { normalizeCode, formatCode, generateCode } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);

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

console.log('\n▶ تنظيف الكود (normalizeCode)');

test('الكود الجديد بصيغ كتابة مختلفة يوصل لنفس القيمة', () => {
  for (const input of ['ramy 4827 1936', 'RAMY-48271936', 'Ramy48271936', '  RAMY 48271936 ']) {
    assert.equal(normalizeCode(input), 'RAMY48271936', `فشل مع ${JSON.stringify(input)}`);
  }
});

test('الأرقام العربية-الهندية (٠-٩) تتحوّل لإنجليزية', () => {
  assert.equal(normalizeCode('RAMY-٤٨٢٧١٩٣٦'), 'RAMY48271936');
});

test('الأرقام الفارسية (۰-۹) تتحوّل لإنجليزية', () => {
  assert.equal(normalizeCode('RAMY-۴۸۲۷۱۹۳۶'), 'RAMY48271936');
});

test('الكود القديم يُنظَّف كما كان', () => {
  assert.equal(normalizeCode('7e6q-vw9f-sbv8'), '7E6QVW9FSBV8');
  assert.equal(normalizeCode('7E6Q VW9F SBV8'), '7E6QVW9FSBV8');
});

test('المدخل الفارغ لا يرمي خطأ', () => {
  assert.equal(normalizeCode(''), '');
});

console.log('\n▶ عرض الكود (formatCode)');

test('الكود الجديد يُعرض RAMY-########', () => {
  assert.equal(formatCode('RAMY48271936'), 'RAMY-48271936');
  assert.equal(formatCode('ramy 48271936'), 'RAMY-48271936');
});

test('الكود القديم يبقى 4-4-4', () => {
  assert.equal(formatCode('7E6QVW9FSBV8'), '7E6Q-VW9F-SBV8');
});

test('الأصفار البادئة مسموحة', () => {
  assert.equal(formatCode('RAMY00123456'), 'RAMY-00123456');
});

console.log('\n▶ توليد الكود (generateCode)');

test('الصيغة RAMY + 8 أرقام', () => {
  for (let i = 0; i < 200; i += 1) {
    assert.match(generateCode(), /^RAMY\d{8}$/);
  }
});

test('الطول 12 موضعاً مثل الأكواد القديمة', () => {
  assert.equal(generateCode().length, 12);
});

test('2000 توليد كلها مختلفة', () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i += 1) seen.add(generateCode());
  assert.equal(seen.size, 2000);
});

if (failed > 0) {
  console.log(`\n❌ ${failed} فشل`);
  process.exitCode = 1;
} else {
  console.log('\n✅ كل اختبارات الأكواد نجحت');
}
