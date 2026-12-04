import { backend } from '@/lib/backend';
import { where } from '@/lib/db/types';
import { byNewest, paginate } from '@/lib/db/clientQuery';
import {
  ACTIVATION_CODE_LENGTH,
  ACTIVATION_CODE_MAX_DAYS,
  ACTIVATION_CODES_MAX_BATCH,
} from '@/lib/constants';
import { isSubscriptionActive } from './subscriptions';
import type { DocData, Timestamp } from '@/lib/db/types';
import type { ActivationCode, AppUser, Course, Page, Subscription } from '@/types/models';

const { db } = backend;

const CODES_COLLECTION = 'codes';
const SUBSCRIPTIONS_COLLECTION = 'subscriptions';
const DAY_MS = 86_400_000;
/** عدد فحوص التفرّد المتوازية في المرة — 50 كوداً تُفحص في قراءة واحدة متوازية */
const CHECKS_CHUNK = 50;
/** أقصى عدد مرات إعادة المحاولة عند تصادم أكواد */
const MAX_UNIQUENESS_TRIES = 10;

/* ───────────────────────────── نصوص وتنسيق ───────────────────────────── */

/** أرقام عربية-هندية (٠-٩) وفارسية (۰-۹) → أرقام إنجليزية، لأن الطالب بيكتب من كيبورد الموبايل */
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function toLatinDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const arabic = ARABIC_DIGITS.indexOf(digit);
    if (arabic >= 0) return String(arabic);
    return String(PERSIAN_DIGITS.indexOf(digit));
  });
}

/**
 * ينظّف الكود: يحوّل الأرقام العربية/الفارسية لإنجليزية، ثم يشيل أي حاجة مش
 * حرف إنجليزي أو رقم ويرفع الحروف كبيرة.
 * فـ "ramy 4827 1936" و"RAMY-48271936" و"RAMY-٤٨٢٧١٩٣٦" كلهم "RAMY48271936".
 */
export function normalizeCode(raw: string): string {
  return toLatinDigits(raw ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * كود النظام الجديد: RAMY + 8 أرقام (12 موضعاً — نفس طول الأكواد القديمة).
 *
 * ملاحظة أمنية: 8 أرقام سهلة الكتابة لكن يمكن تخمينها بالقوة الغاشمة (10^8 احتمال)،
 * والحماية الفعلية هي أن الكود يُستهلك مرة واحدة فقط ولا يُربط بالاشتراك إلا عبر
 * قواعد Firestore (استهلاك + كتابة اشتراك في نفس العملية). لا نضيف أي شيء آخر هنا.
 */
const RAMY_PREFIX = 'RAMY';
const RAMY_CODE_PATTERN = /^RAMY\d{8}$/;

/**
 * يعرض الكود للعرض والطباعة فقط:
 * الكود الجديد "RAMY48271936" → "RAMY-48271936"،
 * والقديم "7E6QVW9FSBV8" → "7E6Q-VW9F-SBV8".
 */
export function formatCode(raw: string): string {
  const clean = normalizeCode(raw);
  if (RAMY_CODE_PATTERN.test(clean)) return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  return clean.replace(/(.{4})(?=.)/g, '$1-');
}

/** وصف المدة بالعربي كما تُطبع على الكوبون */
export function activationDurationLabel(days: number): string {
  const value = Math.max(1, Math.round(days));
  if (value === 30) return 'شهر واحد';
  if (value === 60) return 'شهرين';
  if (value === 90) return '3 شهور';
  if (value === 120) return '4 شهور';
  if (value === 180) return '6 شهور';
  if (value === 365) return 'سنة';
  return `${value} يوم`;
}

/* ───────────────────────────── توليد الأكواد ───────────────────────────── */

/**
 * يولّد كوداً بصيغة RAMY + 8 أرقام، مثال RAMY-48271936.
 *
 * عشوائي آمن تشفيرياً بـ crypto.getRandomValues مع رفض القيم ≥ 250
 * (rejection sampling: 250 = 25 × 10) حتى يكون كل رقم موزّعاً بالتساوي.
 * الأصفار البادئة مسموحة: RAMY-00123456 كود صالح. لا Math.random أبداً.
 *
 * تصدير للاختبارات فقط — الاستخدام الفعلي عبر generateCodes.
 */
export function generateCode(): string {
  let code = RAMY_PREFIX;
  while (code.length < ACTIVATION_CODE_LENGTH) {
    const bytes = new Uint8Array(ACTIVATION_CODE_LENGTH);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      // بيئة بلا crypto (نادرة جداً) — نتوقف بخطأ واضح بدل توليد كود ضعيف قابل للتخمين
      throw new Error('تعذّر توليد كود آمن في هذا المتصفح. حدّث المتصفح ثم أعد المحاولة.');
    }
    for (const byte of bytes) {
      if (byte >= 250) continue; // ارفض 250..255 لتبقى القسمة على 10 متساوية
      code += String(byte % 10);
      if (code.length === ACTIVATION_CODE_LENGTH) break;
    }
  }
  return code;
}

export interface GenerateCodesParams {
  course: Pick<Course, 'id' | 'title' | 'published'>;
  durationDays: number;
  count: number;
  note?: string;
  /** آخر لحظة مسموح فيها استخدام الكود — null يعني بلا تاريخ انتهاء */
  expiresAt?: Date | null;
  /** uid الأدمن الذي يولّد الأكواد */
  createdBy: string;
}

/**
 * يولّد دفعة أكواد (1 إلى 50) في writeBatch واحد.
 *
 * معرّف المستند = الكود نفسه، والفضاء 10^8 احتمال فقط (RAMY + 8 أرقام)،
 * فالتصادم ممكن فعلاً — وbatch.set بيكتب فوق الموجود بصمت لو تكرر المعرّف.
 * لذلك نتحقق فعلياً: لا يكون الكود في الدفعة الحالية ولا موجوداً في Firestore،
 * ونقرأ الموجود في مجموعات متوازية (chunks) لا قراءة وراء الأخرى.
 */
export async function generateCodes(params: GenerateCodesParams): Promise<ActivationCode[]> {
  const count = Math.floor(params.count);
  const durationDays = Math.floor(params.durationDays);
  const note = (params.note ?? '').trim().slice(0, 60);

  if (!Number.isFinite(count) || count < 1 || count > ACTIVATION_CODES_MAX_BATCH) {
    throw new Error(`عدد الأكواد لازم يكون من 1 إلى ${ACTIVATION_CODES_MAX_BATCH}.`);
  }
  if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > ACTIVATION_CODE_MAX_DAYS) {
    throw new Error(`المدة لازم تكون من 1 إلى ${ACTIVATION_CODE_MAX_DAYS} يوم.`);
  }
  if (!params.course?.id) throw new Error('اختر الكورس الأول.');

  // 1) نولّد مرشّحاً فريداً داخل الدفعة نفسها أولاً
  const seen = new Set<string>();
  while (seen.size < count) seen.add(generateCode());
  let candidates = Array.from(seen);

  // 2) نستبعد الموجود فعلاً في Firestore — قراءات متوازية على دفعات
  let tries = 0;
  while (candidates.length > 0) {
    const occupied = new Set<string>();
    for (let i = 0; i < candidates.length; i += CHECKS_CHUNK) {
      const chunk = candidates.slice(i, i + CHECKS_CHUNK);
      const snaps = await Promise.all(chunk.map((code) => db.getDoc(db.doc(`${CODES_COLLECTION}/${code}`))));
      snaps.forEach((snap, index) => {
        if (snap.exists) occupied.add(chunk[index]);
      });
    }
    if (occupied.size === 0) break;

    tries += 1;
    if (tries > MAX_UNIQUENESS_TRIES) {
      throw new Error('تعذّر توليد أكواد فريدة. جرّب تاني.');
    }
    // 3) نستبدل المتصادم بأكواد جديدة (بقيّة الدفعة في المتجر تبقى صالحة)
    const removable = new Set<string>();
    for (const code of occupied) removable.add(code);
    candidates = candidates.filter((code) => !removable.has(code));
    while (candidates.length < count) {
      const next = generateCode();
      if (!seen.has(next)) {
        seen.add(next);
        candidates.push(next);
      }
    }
  }

  const batch = db.batch();
  const created: ActivationCode[] = [];

  for (let i = 0; i < count; i += 1) {
    const code = candidates[i];

    const doc: ActivationCode = {
      id: code,
      code,
      kind: 'subscription',
      courseId: params.course.id,
      courseTitle: params.course.title,
      durationDays,
      status: 'unused',
      note,
      expiresAt: params.expiresAt ? db.Timestamp.fromDate(params.expiresAt) : null,
      createdAt: db.serverTimestamp() as unknown as Timestamp,
      createdBy: params.createdBy,
      usedBy: null,
      usedByName: null,
      usedAt: null,
      subscriptionId: null,
    };
    batch.set(db.doc(`${CODES_COLLECTION}/${code}`), doc as unknown as DocData);
    created.push(doc);
  }

  await batch.commit();
  return created;
}

/* ───────────────────────────── قوائم الأدمن ───────────────────────────── */

/**
 * كل الأكواد — استعلام واحد بلا أي شرط، والترتيب والفلترة والبحث في المتصفح
 * حتى لا يحتاج الموقع إلى أي فهرس مركّب (نفس أسلوب قائمة الطلاب).
 */
export async function getAllCodes(): Promise<ActivationCode[]> {
  const snap = await db.getDocs<ActivationCode>(db.query(db.collection(CODES_COLLECTION)));
  return snap.docs
    .map((doc) => doc.data() as ActivationCode)
    .sort(byNewest('createdAt'));
}

export interface CodesFilter {
  status?: 'unused' | 'used' | 'all';
  /** بحث بالكود أو اسم الطالب أو الملاحظة */
  term?: string;
}

/** يرتّب ويبحث حسب الفلتر — الترتيب الجديد أولاً دائماً */
export function filterCodes(codes: ActivationCode[], filter: CodesFilter): ActivationCode[] {
  const status = filter.status ?? 'all';
  const term = (filter.term ?? '').trim();

  let out = codes;
  if (status !== 'all') out = out.filter((code) => code.status === status);

  if (term) {
    // البحث بالكود يقبل الشكل المنسَّق (بشرطات/مسافات) وبالشكل الخام
    const codeTerm = normalizeCode(term);
    const textTerm = term.toLowerCase();
    out = out.filter(
      (code) =>
        (codeTerm.length > 0 && code.code.includes(codeTerm))
        || (code.usedByName ?? '').toLowerCase().includes(textTerm)
        || (code.note ?? '').toLowerCase().includes(textTerm),
    );
  }
  return out;
}

/** صفحة واحدة من الأكواد مع الفلترة — ترقيم الصفحات في المتصفح */
export async function getCodesPage(
  filter: CodesFilter,
  cursor: unknown[] | null,
  pageSize: number,
): Promise<Page<ActivationCode>> {
  return paginate(filterCodes(await getAllCodes(), filter), cursor, pageSize);
}

/** إحصاءات سريعة للعدّادات أعلى الصفحة */
export function countCodes(codes: ActivationCode[]): { unused: number; used: number; total: number } {
  const used = codes.filter((code) => code.status === 'used').length;
  return { unused: codes.length - used, used, total: codes.length };
}

/** قراءة كود واحد بالمعرّف (بلا شرطات) — تُستخدم في صفحة الطباعة */
export async function getCode(codeId: string): Promise<ActivationCode | null> {
  const clean = normalizeCode(codeId);
  if (clean.length !== ACTIVATION_CODE_LENGTH) return null;
  const snap = await db.getDoc<ActivationCode>(db.doc(`${CODES_COLLECTION}/${clean}`));
  return snap.data() ?? null;
}

/** حذف كود غير مستخدم فقط — الأكواد المستخدمة سجل دائم ولا تُحذف */
export async function deleteCode(codeId: string): Promise<void> {
  const snap = await db.getDoc<ActivationCode>(db.doc(`${CODES_COLLECTION}/${codeId}`));
  const code = snap.data();
  if (!code) throw new Error('الكود غير موجود أو تم حذفه.');
  if (code.status === 'used') {
    throw new Error('لا يمكن حذف كود مستخدم — سجل التفعيل لازم يفضل محفوظ.');
  }
  await db.deleteDoc(db.doc(`${CODES_COLLECTION}/${codeId}`));
}

/* ───────────────────────────── الاستهلاك (الطالب) ───────────────────────────── */

export interface RedeemResult {
  codeId: string;
  courseId: string;
  courseTitle: string;
  /** تاريخ انتهاء الاشتراك بعد التفعيل */
  endAt: Date;
  subscriptionId: string;
  /** true لو الكود مدّد اشتراكاً نشطاً بدل فتح اشتراك جديد */
  extended: boolean;
}

/** رسائل الاستهلاك — كلها عربية، ولا تحتوي الكود نفسه أبداً */
export const CODE_ERRORS = {
  length: 'الكود ناقص أو زيادة. اكتبه زي ما هو مكتوب في الكوبون، مثال: RAMY-12345678.',
  notFound: 'الكود غير صحيح. راجع الحروف والأرقام وجرب تاني.',
  used: 'الكود ده مستخدم قبل كده. لو انت اللي استخدمته، هتلاقي الكورس في لوحتك.',
  expired: 'الكود ده انتهت صلاحيته. اطلب كود جديد من المستر.',
  failed: 'تعذّر تفعيل الكود. اتأكد إن ساعة الموبايل مظبوطة وجرب تاني.',
} as const;

type CodeErrorKey = keyof typeof CODE_ERRORS;

/** خطأ استهلاك يحمل مفتاح الرسالة حتى تعرض الواجهة النص العربي فقط */
export class ActivationCodeError extends Error {
  readonly key: CodeErrorKey;
  constructor(key: CodeErrorKey) {
    super(CODE_ERRORS[key]);
    this.name = 'ActivationCodeError';
    this.key = key;
  }
}

/** حالة الكود بعد قراءته — تُستخدم للتحقق مرة أخرى بعد رفض القواعد */
function rejectIfUnusable(code: ActivationCode | undefined, now: Date): void {
  if (!code) throw new ActivationCodeError('notFound');
  if (code.status === 'used') throw new ActivationCodeError('used');
  if (code.expiresAt && code.expiresAt.toDate().getTime() <= now.getTime()) {
    throw new ActivationCodeError('expired');
  }
}

/**
 * يستهلك كود تفعيل ويفتح/يمدّد كورساً واحداً للطالب.
 *
 * الترتيب مقصود: القراءات كلها قبل الكتابات داخل الـ transaction،
 * لأن معاينة المعاملات في وضع المعاينة تتطلب ذلك، وهي أيضاً شرط Firestore نفسه.
 *
 * الأمان الحقيقي في القواعد: الكود ما يتعلّمش مستخدم إلا لو الاشتراك اتكتب في نفس
 * العملية (getAfter)، والاشتراك ما يتكتبش إلا بكود صالح في نفس العملية.
 */
export async function redeemCode(
  user: Pick<AppUser, 'uid' | 'name' | 'phone'>,
  rawCode: string,
): Promise<RedeemResult> {
  const codeId = normalizeCode(rawCode);
  if (codeId.length !== ACTIVATION_CODE_LENGTH) {
    throw new ActivationCodeError('length');
  }

  const codeRef = db.doc(`${CODES_COLLECTION}/${codeId}`);

  // قراءة أولى قبل المعاملة: كود غير موجود أو مرفوض للمستخدم (get مسموح للطالب)
  let initial: ActivationCode | undefined;
  try {
    const snap = await db.getDoc<ActivationCode>(codeRef);
    initial = snap.data();
  } catch {
    throw new ActivationCodeError('notFound');
  }
  rejectIfUnusable(initial, new Date());

  const code = initial as ActivationCode;
  const durationDays = code.durationDays;

  // اشتراكات الطالب — استعلام where uid فقط (ممنوع getDoc على مسار قد لا يكون موجوداً)
  const mine = await db.getDocs<Subscription>(
    db.query(db.collection(SUBSCRIPTIONS_COLLECTION), where('uid', '==', user.uid)),
  );
  const subscriptions = mine.docs.map((doc) => doc.data() as Subscription);
  const existing = subscriptions.find((item) => item.courseId === code.courseId) ?? null;
  const active = isSubscriptionActive(existing);
  const base = active && existing ? existing.endAt.toDate().getTime() : Date.now();

  // حساب بالميلي ثانية فقط — setMonth/setDate تتأثر بتوقيت الصيف في مصر
  const endAtDate = new Date(base + durationDays * DAY_MS);

  const subscriptionId = `${user.uid}_${code.courseId}`;
  const subscriptionRef = db.doc(`${SUBSCRIPTIONS_COLLECTION}/${subscriptionId}`);

  const subscription = {
    id: subscriptionId,
    uid: user.uid,
    // الاسم والهاتف من ملف الطالب حالياً — لا نثق بأي شيء مكتوب في الكود
    userName: user.name,
    userPhone: user.phone,
    courseId: code.courseId,
    courseTitle: code.courseTitle,
    status: 'active',
    startAt: active && existing ? existing.startAt : (db.serverTimestamp() as unknown as Timestamp),
    endAt: db.Timestamp.fromDate(endAtDate),
    source: 'code',
    paymentRequestId: null,
    redeemCodeId: codeId,
    createdAt: active && existing
      ? existing.createdAt
      : (existing?.createdAt ?? (db.serverTimestamp() as unknown as Timestamp)),
    updatedAt: db.serverTimestamp() as unknown as Timestamp,
  };

  try {
    await db.runTransaction(async (tx) => {
      // كل القراءات أولاً
      const fresh = await tx.get<ActivationCode>(codeRef);
      const current = fresh.data();
      if (!current) throw new ActivationCodeError('notFound');
      if (current.status === 'used') throw new ActivationCodeError('used');
      if (current.expiresAt && current.expiresAt.toDate().getTime() <= Date.now()) {
        throw new ActivationCodeError('expired');
      }

      // ثم الكتابات — الاثنان معاً أو لا شيء
      tx.set(subscriptionRef, subscription as unknown as DocData);
      tx.update(codeRef, {
        status: 'used',
        usedBy: user.uid,
        usedByName: user.name,
        usedAt: db.serverTimestamp(),
        subscriptionId,
      });
    });
  } catch (error) {
    // لو القواعد رفضت لسبب غير واضح: نقرأ الكود مرة أخرى لمعرفة إن كان استُهلك للتو
    if (error instanceof ActivationCodeError) throw error;
    let latest: ActivationCode | undefined;
    try {
      const snap = await db.getDoc<ActivationCode>(codeRef);
      latest = snap.data();
    } catch {
      latest = undefined;
    }
    if (latest && latest.status === 'used') throw new ActivationCodeError('used');
    throw new ActivationCodeError('failed');
  }

  return {
    codeId,
    courseId: code.courseId,
    courseTitle: code.courseTitle,
    endAt: endAtDate,
    subscriptionId,
    extended: active,
  };
}
