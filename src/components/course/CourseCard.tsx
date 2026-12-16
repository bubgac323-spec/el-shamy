import { Link } from 'react-router-dom';
import { ArrowLeft, Layers, PlayCircle } from 'lucide-react';
import { Badge } from '@/components/ui';
import { GRADE_SHORT_LABEL } from '@/lib/constants';
import { courseImageUrl, formatCurrency, formatLectures, formatSections, isFreeCourse } from '@/lib/utils';
import { subscriptionDurationLabel } from '@/services/subscriptions';
import type { Course } from '@/types/models';

export function CourseCard({ course, subscribed = false }: { course: Course; subscribed?: boolean }) {
  return (
    <Link
      to={`/courses/${course.id}`}
      className="group card card-hover flex h-full flex-col overflow-hidden focus-visible:ring-2 focus-visible:ring-accent"
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-navy-900">
        <img
          src={courseImageUrl(course.imageUrl)}
          alt={course.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-navy-950/60 via-transparent to-transparent" aria-hidden />
        <Badge variant="gold" className="absolute start-3 top-3">
          {GRADE_SHORT_LABEL[course.grade]}
        </Badge>
        {/* نفس الكورس اللي في «كورساتي» — علامة واضحة بدل ما يتحسب كورس تاني */}
        {subscribed && (
          <Badge variant="success" className="absolute end-3 top-3">
            مشترك
          </Badge>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="line-clamp-2 text-base font-extrabold leading-snug transition-colors group-hover:text-gold-700 dark:group-hover:text-gold-300 sm:text-lg">
          {course.title}
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted">{course.subtitle || course.description}</p>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-medium text-muted">
          <span className="inline-flex items-center gap-1">
            <PlayCircle className="h-3.5 w-3.5 text-gold-600 dark:text-gold-300" aria-hidden />
            {formatLectures(course.lecturesCount)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Layers className="h-3.5 w-3.5 text-gold-600 dark:text-gold-300" aria-hidden />
            {formatSections(course.sectionsCount)}
          </span>
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-4">
          <div>
            {isFreeCourse(course.price) ? (
              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400">مجاني</p>
            ) : (
              <p className="text-xl font-black tabular text-fg">{formatCurrency(course.price)}</p>
            )}
            <p className="text-[13px] text-muted">{subscriptionDurationLabel(course)}</p>
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-bold text-gold-700 transition-transform group-hover:-translate-x-1 dark:text-gold-300">
            التفاصيل
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
  );
}
