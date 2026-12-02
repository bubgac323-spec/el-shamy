import { Home, Search } from 'lucide-react';
import { ButtonLink } from '@/components/ui';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';

export default function NotFoundPage() {
  useDocumentMeta({
    title: 'الصفحة غير موجودة',
    description: 'الصفحة التي تبحث عنها غير موجودة أو تم نقلها.',
    noIndex: true,
  });

  return (
    <div className="container-app flex min-h-[60vh] flex-col items-center justify-center py-16 text-center">
      <p className="gold-text text-7xl font-black sm:text-8xl">404</p>
      <h1 className="mt-4 text-2xl font-extrabold sm:text-3xl">الصفحة غير موجودة</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted sm:text-base">
        ربما تم نقل الصفحة أو أن الرابط غير صحيح. يمكنك العودة للرئيسية أو تصفّح الكورسات المتاحة.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink to="/" variant="gold" icon={<Home className="h-4 w-4" aria-hidden />}>
          الصفحة الرئيسية
        </ButtonLink>
        <ButtonLink to="/courses" variant="outline" icon={<Search className="h-4 w-4" aria-hidden />}>
          تصفّح الكورسات
        </ButtonLink>
      </div>
    </div>
  );
}
