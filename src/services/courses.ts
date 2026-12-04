import { backend } from '@/lib/backend';
import { cachedFetch, invalidateCache } from '@/lib/cache';
import { where } from '@/lib/db/types';
import { COURSE_IMAGE_FALLBACK } from '@/lib/constants';
import { extractYouTubeId } from '@/lib/youtube';
import { assertDocumentSize, generateId } from '@/lib/utils';
import { deleteExamCascade } from './exams';
import { deletePaths } from './collections';
import type {
  Attachment,
  Course,
  CourseBundle,
  CourseGrade,
  CourseSection,
  Lecture,
  LectureSecret,
  SubscriptionType,
} from '@/types/models';

const { db } = backend;

const CACHE_TTL = 10 * 60 * 1000;
const COURSES_KEY = 'courses:published';
const courseKey = (id: string) => `course:${id}`;

function invalidate(): void {
  invalidateCache('course');
}

export interface CourseInput {
  /** اختياري — يُستخدم فقط عند إنشاء كورس جديد لإضافة أول محاضرة برابط يوتيوب */
  firstLectureTitle?: string;
  firstLectureVideo?: string;
  title: string;
  subtitle: string;
  description: string;
  grade: CourseGrade;
  price: number;
  imageUrl: string;
  subscriptionType: SubscriptionType;
  durationMonths: number;
  features: string[];
  published: boolean;
  order: number;
}

export interface SectionInput {
  title: string;
  description: string;
}

export interface LectureInput {
  title: string;
  description: string;
  sectionId: string;
  durationMinutes: number;
  isPreview: boolean;
  videoId: string;
  attachments: Attachment[];
}

/**
 * ترتيب العرض: حسب حقل order ثم المعرّف.
 * الترتيب يتم في المتصفح حتى لا يعتمد الموقع على فهرس مركّب (published + order) في Firestore،
 * وحتى لا تختفي الكورسات التي أُنشئت يدوياً من الكونسول بدون حقل order
 * (استعلام orderBy يستبعد المستندات التي ينقصها الحقل).
 */
function byDisplayOrder(a: Course, b: Course): number {
  const diff = (a.order ?? 0) - (b.order ?? 0);
  return diff !== 0 ? diff : a.id.localeCompare(b.id);
}

/* ───────────────────────────── قراءة عامة (مع كاش) ───────────────────────────── */

export async function getPublishedCourses(): Promise<Course[]> {
  return cachedFetch<Course[]>(COURSES_KEY, CACHE_TTL, async () => {
    // استعلام مساواة فقط (published == true): يعمل بالفهرس التلقائي للحقل
    // ولا يحتاج فهرساً مركّباً غير منشور — لذلك لا يظهر خطأ "إعداد غير مكتمل" للزوار.
    const snap = await db.getDocs<Course>(db.query(db.collection('courses'), where('published', '==', true)));
    return snap.docs.map((doc) => doc.data() as Course).sort(byDisplayOrder);
  });
}

/**
 * يبطل كاش كورس واحد (الباندل فقط) — يُستخدم بعد تفعيل كود حتى تظهر اللوحة فوراً.
 * لا يمسّ كاش قائمة الكورسات.
 */
export function invalidateCourseBundle(courseId: string): void {
  invalidateCache(courseKey(courseId));
}

/** الكورس + أقسامه + قائمة المحاضرات (بدون معرّفات الفيديو) — تُكاش 10 دقائق */
export async function getCourseBundle(courseId: string): Promise<CourseBundle | null> {
  return cachedFetch<CourseBundle | null>(courseKey(courseId), CACHE_TTL, async () => {
    const bundle = await fetchCourseBundle(courseId);
    return bundle && bundle.course.published ? bundle : null;
  });
}

/* ───────────────────────────── قراءة الأدمن ───────────────────────────── */

export async function getAllCourses(): Promise<Course[]> {
  const snap = await db.getDocs<Course>(db.query(db.collection('courses')));
  return snap.docs.map((doc) => doc.data() as Course).sort(byDisplayOrder);
}

export async function fetchCourseBundle(courseId: string): Promise<CourseBundle | null> {
  const [courseSnap, sectionsSnap, lecturesSnap] = await Promise.all([
    db.getDoc<Course>(db.doc(`courses/${courseId}`)),
    db.getDocs<CourseSection>(db.query(db.collection(`courses/${courseId}/sections`))),
    db.getDocs<Lecture>(db.query(db.collection(`courses/${courseId}/lectures`))),
  ]);
  if (!courseSnap.exists) return null;
  // الترتيب في المتصفح — لا orderBy داخل الاستعلام حتى لا نحتاج فهرساً مركّباً
  return {
    course: courseSnap.data() as Course,
    sections: sectionsSnap.docs.map((doc) => doc.data() as CourseSection).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    lectures: lecturesSnap.docs.map((doc) => doc.data() as Lecture).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  };
}

/** معرّف الفيديو والمرفقات — مسموح للمشتركين فقط حسب Security Rules */
export async function getLectureSecret(lectureId: string): Promise<LectureSecret | null> {
  const snap = await db.getDoc<LectureSecret>(db.doc(`lectureSecrets/${lectureId}`));
  return snap.data() ?? null;
}

export async function getLectureSecrets(lectureIds: string[]): Promise<Record<string, LectureSecret>> {
  const entries = await Promise.all(
    lectureIds.map(async (id) => {
      const secret = await getLectureSecret(id);
      return [id, secret] as const;
    }),
  );
  const out: Record<string, LectureSecret> = {};
  for (const [id, secret] of entries) {
    if (secret) out[id] = secret;
  }
  return out;
}

/* ───────────────────────────── إدارة الكورسات ───────────────────────────── */

/** إنشاء كورس — وبخطوة واحدة اختيارية: أول قسم وأول محاضرة برابط يوتيوب (بدون رفع ملفات) */
export async function createCourse(input: CourseInput): Promise<string> {
  const id = generateId();
  const now = db.serverTimestamp();
  const videoId = extractYouTubeId(input.firstLectureVideo ?? '');
  const { firstLectureTitle, firstLectureVideo: _video, ...course } = input;
  const courseDoc = {
    ...course,
    id,
    // الصورة مرفوعة من الجهاز (base64) — لو لم يختر الأدمن صورة تُستخدم صورة الغلاف الافتراضية
    imageUrl: input.imageUrl.trim() || COURSE_IMAGE_FALLBACK,
    features: input.features.map((item) => item.trim()).filter(Boolean),
    sectionsCount: 0,
    lecturesCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  // حدّ المستند في Firestore هو 1 ميجابايت — نتحقق قبل الكتابة حتى تظهر رسالة عربية واضحة
  assertDocumentSize(courseDoc, 'بيانات الكورس');
  await db.setDoc(db.doc(`courses/${id}`), courseDoc);
  if (videoId) {
    const sectionId = generateId();
    const lectureId = generateId();
    const batch = db.batch();
    batch.set(db.doc(`courses/${id}/sections/${sectionId}`), {
      id: sectionId,
      courseId: id,
      title: 'المحاضرات',
      description: '',
      order: 0,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(db.doc(`courses/${id}/lectures/${lectureId}`), {
      id: lectureId,
      courseId: id,
      sectionId,
      title: firstLectureTitle?.trim() || 'المحاضرة الأولى',
      description: '',
      order: 0,
      durationMinutes: 0,
      isPreview: false,
      hasExam: false,
      examId: null,
      attachmentsCount: 0,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(db.doc(`lectureSecrets/${lectureId}`), {
      id: lectureId,
      courseId: id,
      lectureId,
      videoId,
      attachments: [],
      updatedAt: now,
    });
    await batch.commit();
    await refreshCourseCounts(id);
  }
  invalidate();
  return id;
}

export async function updateCourse(courseId: string, patch: Partial<CourseInput>): Promise<void> {
  // حقول المحاضرة الأولى تُحفظ عند الإنشاء فقط
  const { firstLectureTitle: _title, firstLectureVideo: _video, ...next } = patch;
  if (next.imageUrl !== undefined) next.imageUrl = next.imageUrl.trim() || COURSE_IMAGE_FALLBACK;
  if (next.features) next.features = next.features.map((item) => item.trim()).filter(Boolean);
  const update = { ...next, updatedAt: db.serverTimestamp() };
  assertDocumentSize(update, 'بيانات الكورس');
  await db.updateDoc(db.doc(`courses/${courseId}`), update);
  invalidate();
}

export async function deleteCourse(courseId: string): Promise<void> {
  const [sectionsSnap, lecturesSnap, examsSnap] = await Promise.all([
    db.getDocs<CourseSection>(db.query(db.collection(`courses/${courseId}/sections`))),
    db.getDocs<Lecture>(db.query(db.collection(`courses/${courseId}/lectures`))),
    db.getDocs<{ id: string }>(db.query(db.collection('exams'), where('courseId', '==', courseId))),
  ]);

  const paths: string[] = [
    ...sectionsSnap.docs.map((doc) => doc.path),
    ...lecturesSnap.docs.map((doc) => doc.path),
    ...lecturesSnap.docs.map((doc) => `lectureSecrets/${doc.id}`),
    `courses/${courseId}`,
  ];

  const examPaths = await Promise.all(
    examsSnap.docs.map(async (exam) => {
      const [questions, keys] = await Promise.all([
        db.getDocs(db.query(db.collection(`exams/${exam.id}/questions`))),
        db.getDocs(db.query(db.collection(`exams/${exam.id}/answerKeys`))),
      ]);
      return [...questions.docs.map((d) => d.path), ...keys.docs.map((d) => d.path), exam.path];
    }),
  );
  await deletePaths([...paths, ...examPaths.flat()]);
  invalidate();
}

export async function refreshCourseCounts(courseId: string): Promise<void> {
  const [sections, lectures] = await Promise.all([
    db.getDocs(db.query(db.collection(`courses/${courseId}/sections`))),
    db.getDocs(db.query(db.collection(`courses/${courseId}/lectures`))),
  ]);
  await db.updateDoc(db.doc(`courses/${courseId}`), {
    sectionsCount: sections.size,
    lecturesCount: lectures.size,
    updatedAt: db.serverTimestamp(),
  });
}

/* ───────────────────────────── إدارة الأقسام ───────────────────────────── */

export async function createSection(courseId: string, input: SectionInput): Promise<string> {
  const id = generateId();
  const existing = await db.getDocs(db.query(db.collection(`courses/${courseId}/sections`)));
  const now = db.serverTimestamp();
  await db.setDoc(db.doc(`courses/${courseId}/sections/${id}`), {
    id,
    courseId,
    title: input.title.trim(),
    description: input.description.trim(),
    order: existing.size,
    createdAt: now,
    updatedAt: now,
  });
  await refreshCourseCounts(courseId);
  invalidate();
  return id;
}

export async function updateSection(courseId: string, sectionId: string, input: SectionInput): Promise<void> {
  await db.updateDoc(db.doc(`courses/${courseId}/sections/${sectionId}`), {
    title: input.title.trim(),
    description: input.description.trim(),
    updatedAt: db.serverTimestamp(),
  });
  invalidate();
}

export async function deleteSection(courseId: string, sectionId: string): Promise<void> {
  const lecturesSnap = await db.getDocs<Lecture>(
    db.query(db.collection(`courses/${courseId}/lectures`), where('sectionId', '==', sectionId)),
  );
  const examIds = lecturesSnap.docs
    .map((doc) => doc.data()?.examId)
    .filter((id): id is string => Boolean(id));
  for (const examId of examIds) await deleteExamCascade(examId);

  await deletePaths([
    ...lecturesSnap.docs.map((doc) => doc.path),
    ...lecturesSnap.docs.map((doc) => `lectureSecrets/${doc.id}`),
    `courses/${courseId}/sections/${sectionId}`,
  ]);
  await refreshCourseCounts(courseId);
  invalidate();
}

export async function reorderSections(courseId: string, orderedIds: string[]): Promise<void> {
  const batch = db.batch();
  orderedIds.forEach((id, index) => {
    batch.update(db.doc(`courses/${courseId}/sections/${id}`), { order: index, updatedAt: db.serverTimestamp() });
  });
  await batch.commit();
  invalidate();
}

/* ───────────────────────────── إدارة المحاضرات ───────────────────────────── */

export async function createLecture(courseId: string, input: LectureInput): Promise<string> {
  const id = generateId();
  const existing = await db.getDocs<Lecture>(
    db.query(db.collection(`courses/${courseId}/lectures`), where('sectionId', '==', input.sectionId)),
  );
  const now = db.serverTimestamp();
  const batch = db.batch();
  batch.set(db.doc(`courses/${courseId}/lectures/${id}`), {
    id,
    courseId,
    sectionId: input.sectionId,
    title: input.title.trim(),
    description: input.description.trim(),
    order: existing.size,
    durationMinutes: input.durationMinutes,
    isPreview: input.isPreview,
    hasExam: false,
    examId: null,
    attachmentsCount: input.attachments.length,
    createdAt: now,
    updatedAt: now,
  });
  batch.set(db.doc(`lectureSecrets/${id}`), {
    id,
    courseId,
    lectureId: id,
    videoId: input.videoId,
    attachments: input.attachments,
    updatedAt: now,
  });
  await batch.commit();
  await refreshCourseCounts(courseId);
  invalidate();
  return id;
}

export async function updateLecture(courseId: string, lectureId: string, input: LectureInput): Promise<void> {
  const lectureRef = db.doc(`courses/${courseId}/lectures/${lectureId}`);
  const snap = await db.getDoc<Lecture>(lectureRef);
  const current = snap.data();
  if (!current) throw new Error('المحاضرة غير موجودة.');

  let order = current.order;
  if (input.sectionId !== current.sectionId) {
    const target = await db.getDocs<Lecture>(
      db.query(db.collection(`courses/${courseId}/lectures`), where('sectionId', '==', input.sectionId)),
    );
    order = target.size;
  }

  const now = db.serverTimestamp();
  const batch = db.batch();
  batch.update(lectureRef, {
    sectionId: input.sectionId,
    title: input.title.trim(),
    description: input.description.trim(),
    order,
    durationMinutes: input.durationMinutes,
    isPreview: input.isPreview,
    attachmentsCount: input.attachments.length,
    updatedAt: now,
  });
  batch.set(
    db.doc(`lectureSecrets/${lectureId}`),
    { id: lectureId, courseId, lectureId, videoId: input.videoId, attachments: input.attachments, updatedAt: now },
    { merge: true },
  );
  await batch.commit();
  invalidate();
}

/**
 * يحفظ مدة الفيديو الحقيقية (بالدقائق) بعد قراءتها من مشغّل يوتيوب.
 * دالة مستقلة عن updateLecture عمداً: تُستخدم من زر «جلب المدة» في لوحة المستر،
 * ولا تلمس أي حقل آخر في المحاضرة.
 */
export async function updateLectureDuration(courseId: string, lectureId: string, durationMinutes: number): Promise<void> {
  const minutes = Math.max(1, Math.round(durationMinutes));
  await db.updateDoc(db.doc(`courses/${courseId}/lectures/${lectureId}`), {
    durationMinutes: minutes,
    updatedAt: db.serverTimestamp(),
  });
  invalidate();
}

export async function deleteLecture(courseId: string, lectureId: string): Promise<void> {
  const snap = await db.getDoc<Lecture>(db.doc(`courses/${courseId}/lectures/${lectureId}`));
  const lecture = snap.data();
  if (lecture?.examId) await deleteExamCascade(lecture.examId);
  await deletePaths([`courses/${courseId}/lectures/${lectureId}`, `lectureSecrets/${lectureId}`]);
  await refreshCourseCounts(courseId);
  invalidate();
}

export async function reorderLectures(courseId: string, orderedIds: string[]): Promise<void> {
  const batch = db.batch();
  orderedIds.forEach((id, index) => {
    batch.update(db.doc(`courses/${courseId}/lectures/${id}`), { order: index, updatedAt: db.serverTimestamp() });
  });
  await batch.commit();
  invalidate();
}
