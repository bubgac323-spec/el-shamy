import { backend } from '@/lib/backend';
import { where } from '@/lib/db/types';
import { byNewest, paginate } from '@/lib/db/clientQuery';
import {
  ACTIVATION_CODE_ALPHABET,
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

/* ───────────────────────────── نصوص وتنسيق ───────────────────────────── */

/**
 * ينظّف الكود: يشيل أي حاجة مش حرف إنجليزي أو رقم ويرفع الحروف كبيرة.
 * فـ "abcd-efgh-jklm" و"ABCD EFGH JKLM" يبقوا نفس الكود "ABCDEFGHJKLM".
 */
export function normalizeCode(raw: string): string {
  return (raw ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/** يعرض الكود 4-4-4 بشرطات للعرض والطباعة فقط: ABCD-EFGH-JKLM */
export function formatCode(raw: string): string {
  const clean = normalizeCode(raw);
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
 * كود عشوائي آمن تشفيرياً بـ crypto.getRandomValues مع رفض القيم الخارجة عن المضاعف
 * (rejection sampling) حتى لا تكون بعض الحروف أكثر احتمالاً من غيرها.
 * نفس المنطق المستخدم في كود الحضور — منسوخ هنا عن قصد حتى لا يُلمس attendance.ts.
 */
function generateCode(): string {
  const size = ACTIVATION_CODE_ALPHABET.length;
  const highest = Math.floor(256 / size) * size;
  let code = '';
  while (code.length < ACTIVATION_CODE_LENGTH) {
    const bytes = new Uint8Array(ACTIVATION_CODE_LENGTH);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      // بيئة بلا crypto (نادرة جداً) — نتوقف بخطأ واضح بدل توليد كود ضعيف قابل للتخمين
      throw new Error('تعذّر توليد كود آمن في هذا المتصفح. حدّث المتصفح ثم أعد المحاولة.');
    }
    for (const byte of bytes) {
      if (byte >= highest) continue;
      code += ACTIVATION_CODE_ALPHABET[byte % size];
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
 * معرّف المستند = الكود نفسه (بلا شرطات) — لا نحتاج استعلاماً للتأكد من عدم التكرار
 * لأن التصادم في 12 موضعاً من 32 حرفاً احتمال مهمَل، والكتابة بنفس المعرّف تستبدل القديم.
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

  const batch = db.batch();
  const created: ActivationCode[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < count; i += 1) {
    let code = generateCode();
    // حماية إضافية داخل الدفعة نفسها ضد أي تصادم عشوائي
    while (seen.has(code)) code = generateCode();
    seen.add(code);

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
  length: `الكود لازم يكون ${ACTIVATION_CODE_LENGTH} حرف أو رقم. راجع الكود وجرب تاني.`,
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
  const now = new Date();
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
    startAt: active && existing ? existing.startAt : db.Timestamp.fromDate(now),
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
