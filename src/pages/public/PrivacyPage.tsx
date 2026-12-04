import { Link } from 'react-router-dom';
import { Database, Eye, Lock, Mail, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Card } from '@/components/ui';
import { PLATFORM_NAME } from '@/lib/constants';

/**
 * سياسة الخصوصية العامة — صفحة عربية متاحة بدون تسجيل دخول.
 * النص الرسمي المتفق عليه في البند 8 مع تفصيل مصدر البيانات وحقوق الطالب.
 */
export default function PrivacyPage() {
  useDocumentMeta({
    title: 'سياسة الخصوصية',
    description: 'سياسة الخصوصية في منصة الشامي: كيف نستخدم بياناتك، وأين تُخزَّن، ومن يراها.',
  });

  return (
    <div className="container-app max-w-3xl py-10 sm:py-14">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy-900 text-gold-300 dark:bg-navy-800">
          <ShieldCheck className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-black sm:text-3xl">سياسة الخصوصية</h1>
          <p className="mt-1 text-sm text-muted">آخر تحديث: ديسمبر 2026</p>
        </div>
      </div>

      <Card className="mt-8 space-y-6 p-6 sm:p-8">
        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <UserCheck className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            إيه البيانات اللي بنجمعها؟
          </h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
            <li>• الاسم، رقم الموبايل، رقم ولي الأمر، الصف الدراسي، والمحافظة اللي بتختارها بنفسك عند التسجيل.</li>
            <li>• البريد الإلكتروني وكلمة المرور (كلمة المرور مشفّرة عند Firebase، ومحدش يقدر يقراها — ولا إحنا).</li>
            <li>• تقدّمك في المحاضرات، إجاباتك في الامتحانات، درجاتك، ونقاطك في لوحة الشرف.</li>
            <li>• معرّف الجهاز اللي بتدخل منه (لمنع مشاركة الحساب بين أكتر من جهاز) ووقت آخر دخول.</li>
            <li>• صورة إيصال التحويل لو بعتّها لتفعيل الاشتراك.</li>
          </ul>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Eye className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            بنستخدمها في إيه؟
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            بنستخدم بياناتك لإدارة حسابك ومتابعة تقدّمك فقط. بياناتك متخزنة على خوادم Google Firebase، ومابنبيعهاش ولا
            بنشاركها مع أي طرف تاني. اسمك ونقاطك بيظهروا لزملائك في لوحة الشرف. رقم ولي الأمر للتواصل عند الحاجة. تقدر
            تطلب حذف حسابك بالتواصل مع إدارة المنصة.
          </p>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Database className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            فين بتتخزن البيانات؟
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            كل بيانات المنصة متخزنة على Google Firebase (Firestore وAuthentication) — بنستخدمها كبنية تحتية تقنية بس.
            المنصة مش بتستخدم خدمات تحليل إعلاني ولا بتبيع بيانات لأي شركة تالتة.
          </p>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Lock className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            مين يقدر يشوف بياناتك؟
          </h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
            <li>• <strong className="text-fg">إدارة المنصة</strong> (المستر) — لمتابعة الاشتراكات، تصحيح الامتحانات، والدعم الفني.</li>
            <li>• <strong className="text-fg">زملاؤك في الكورس</strong> — اسمك ونقاطك في لوحة الشرف فقط.</li>
            <li>• <strong className="text-fg">إجاباتك الصحيحة ومفاتيح الامتحانات</strong> — محدش يقدر يقراها غير إدارة المنصة.</li>
          </ul>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Trash2 className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            حذف الحساب
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            لو عايز تحذف حسابك أو أي بيانات عندك: كلّم إدارة المنصة من صفحة{' '}
            <Link to="/#contact" className="font-bold text-gold-700 underline-offset-2 hover:underline dark:text-gold-300">
              تواصل معنا
            </Link>
            ، وهنحذف الحساب والدرجات وصور الإيصالات خلال مدة معقولة.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-surface-2/60 p-4">
          <h2 className="flex items-center gap-2 text-sm font-extrabold">
            <Mail className="h-4 w-4 text-gold-600 dark:text-gold-300" aria-hidden />
            استفسار عن الخصوصية؟
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            راسل إدارة {PLATFORM_NAME} من داخل المنصة، أو من أرقام التواصل المنشورة في صفحة الهبوط.
          </p>
        </section>
      </Card>

      <p className="mt-6 text-center text-xs text-muted">
        اقرأ كذلك{' '}
        <Link to="/terms" className="font-bold text-gold-700 underline-offset-2 hover:underline dark:text-gold-300">
          شروط الاستخدام
        </Link>
      </p>
    </div>
  );
}
