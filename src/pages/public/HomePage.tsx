import { DEFAULT_SETTINGS } from '@/lib/defaults';
import { getPublishedCourses } from '@/services/courses';
import { useAsync } from '@/hooks/useAsync';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { Hero } from '@/components/landing/Hero';
import {
  AboutSection,
  ContactSection,
  CoursesShowcase,
  FaqSection,
  FeaturesSection,
  StatsSection,
  TestimonialsSection,
} from '@/components/landing/Sections';

export default function HomePage() {
  const { data: settings } = useSiteSettings();
  const { data: courses, loading, error, reload } = useAsync(getPublishedCourses, []);
  const current = settings ?? DEFAULT_SETTINGS;

  useDocumentMeta({
    title: `${current.platformName} — ${current.teacherName} | دروس ${current.subject} للثانوية العامة`,
    description: current.heroSubtitle,
  });

  return (
    <>
      <Hero settings={current} />
      <StatsSection stats={current.stats} />
      <AboutSection settings={current} />
      <CoursesShowcase courses={courses} loading={loading} error={error} onRetry={reload} />
      <FeaturesSection />
      <TestimonialsSection items={current.testimonials} />
      <FaqSection items={current.faqs} />
      <ContactSection settings={current} />
    </>
  );
}
