import { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { getPublishedCourses } from '@/services/courses';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { CourseCard } from '@/components/course/CourseCard';
import { EmptyState, ErrorState, Input, Skeleton, Tabs } from '@/components/ui';
import { GRADES, GRADE_SHORT_LABEL } from '@/lib/constants';
import { normalizeArabic } from '@/lib/utils';
import type { CourseGrade } from '@/types/models';

export default function CoursesPage() {
  const { data: courses, loading, error, reload } = useAsync(getPublishedCourses, []);
  const [grade, setGrade] = useState<'all' | CourseGrade>('all');
  const [search, setSearch] = useState('');

  useDocumentMeta({
    title: 'الكورسات المتاحة',
    description: 'تصفّح كورسات اللغة الإنجليزية لابتدائي وإعدادي، واشترك أونلاين بخطوات بسيطة.',
  });

  const filtered = useMemo(() => {
    const term = normalizeArabic(search);
    return (courses ?? []).filter((course) => {
      const gradeMatch = grade === 'all' || course.grade === grade || course.grade === 'all';
      if (!gradeMatch) return false;
      if (!term) return true;
      return normalizeArabic(`${course.title} ${course.subtitle} ${course.description}`).includes(term);
    });
  }, [courses, grade, search]);

  const hasFilters = grade !== 'all' || search.trim().length > 0;

  // الصفوف التسعة + أي صف قديم موجود فعلاً في الكورسات عشان يفضل قابل للفلترة
  const legacyGrades = useMemo(() => {
    const known = new Set(GRADES.map((item) => item.value as string));
    const found = new Set<string>();
    (courses ?? []).forEach((course) => {
      if (course.grade && course.grade !== 'all' && !known.has(course.grade)) found.add(course.grade);
    });
    return [...found];
  }, [courses]);

  const tabs = [
    { value: 'all', label: 'كل الصفوف', count: courses?.length },
    ...GRADES.map((item) => ({
      value: item.value,
      label: item.short,
      count: courses?.filter((course) => course.grade === item.value || course.grade === 'all').length,
    })),
    ...legacyGrades.map((value) => ({
      value,
      label: GRADE_SHORT_LABEL[value as CourseGrade] ?? 'صف قديم',
      count: courses?.filter((course) => course.grade === value).length,
    })),
  ];

  return (
    <div className="pb-20">
      <section className="hero-bg py-12 text-fg sm:py-16">
        <div className="container-app">
          <h1 className="text-2xl font-black text-fg sm:text-4xl">الكورسات المتاحة</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            اختر صفك الدراسي وابدأ رحلة التفوق. كل كورس يحتوي على محاضرات مسجّلة في القواعد والمفردات والقراءة والكتابة، مع امتحانات إلكترونية ومرفقات شاملة للمنهج.
          </p>
        </div>
      </section>

      <div className="container-app mt-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs items={tabs} value={grade} onChange={(value) => setGrade(value as 'all' | CourseGrade)} ariaLabel="تصفية حسب الصف الدراسي" />
          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث عن كورس..."
              className="ps-10"
              aria-label="ابحث عن كورس"
            />
          </div>
        </div>

        <div className="mt-8">
          {error ? (
            <ErrorState message={error} onRetry={reload} />
          ) : loading && !courses ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-80 w-full rounded-2xl" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            hasFilters ? (
              <EmptyState
                icon={<BookOpen className="h-7 w-7" aria-hidden />}
                title="لا توجد كورسات مطابقة"
                description="جرّب اختيار صف دراسي آخر أو مسح كلمة البحث."
              />
            ) : (
              <EmptyState
                icon={<BookOpen className="h-7 w-7" aria-hidden />}
                title="لا توجد كورسات بعد"
                description="لم تُنشر أي كورسات حتى الآن. تُضاف الكورسات الجديدة باستمرار — تابعنا قريباً."
              />
            )
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map((course) => (
                <CourseCard key={course.id} course={course} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
