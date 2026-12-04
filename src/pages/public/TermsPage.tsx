import { Link } from 'react-router-dom';
import { BookOpen, CalendarClock, ShieldCheck, Smartphone, UserX, Wallet } from 'lucide-react';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Card } from '@/components/ui';

/** شروط الاستخدام العامة — صفحة عربية متاحة بدون تسجيل دخول */
export default function TermsPage() {
  useDocumentMeta({
    title: 'شروط الاستخدام',
    description: 'شروط استخدام منصة الشامي: الحساب، الاشتراك، المحتوى، ومحفظة الرصيد.',
  });

  return (
    <div className="container-app max-w-3xl py-10 sm:py-14">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-navy-900 text-gold-300 dark:bg-navy-800">
          <ShieldCheck className="h-6 w-6" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-black sm:text-3xl">شروط الاستخدام</h1>
          <p className="mt-1 text-sm text-muted">آخر تحديث: ديسمبر 2026</p>
        </div>
      </div>

      <Card className="mt-8 space-y-6 p-6 sm:p-8">
        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Smartphone className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            حساب واحد لكل طالب — وجهاز واحد لكل حساب
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            حسابك مربوط بجهاز واحد فقط. لو دخلت من جهاز تاني الحساب مش هيفتح عليه، ولازم المستر يعمل «إعادة تعيين
            الجهاز» من صفحة الطلاب عشان تدخل من الجهاز الجديد. الحساب شخصي وممنوع مشاركته مع أي شخص آخر.
          </p>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <CalendarClock className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            الاشتراك والمدة
          </h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
            <li>• الاشتراك بيفتح محاضرات الكورس وامتحاناته للمدة المحددة فقط.</li>
            <li>• تجديد الاشتراك وهو نشط بيضيف المدة الجديدة لنهاية الاشتراك الحالي.</li>
            <li>• الاشتراك بيتفعّل بعد تأكيد إدارة المنصة لطلب الدفع أو باستخدام كود تفعيل صحيح.</li>
          </ul>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Wallet className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            محفظة الرصيد
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            رصيد المحفظة يُستخدم داخل المنصة فقط ولا يُسترد نقديًا ولا يتحول إلى نقود، وأي استثناء بقرار إدارة المنصة.
          </p>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <BookOpen className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            المحتوى والامتحانات
          </h2>
          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted">
            <li>• كل المحاضرات والملفات والامتحانات ملك لمنصة الشامي، وممنوع تحميلها أو إعادة نشرها.</li>
            <li>• المحاولات المسموحة لكل امتحان محددة من المستر، والنتيجة بتظهر بعد مراجعته.</li>
            <li>• أي محاولة غش أو تسريب للأسئلة بتعرض الحساب للإيقاف بدون استرداد الاشتراك.</li>
          </ul>
        </section>

        <section>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <UserX className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
            إيقاف الحساب
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            بنحتفظ بحق إيقاف أي حساب يخالف الشروط دي أو يحاول الوصول غير المصرّح به لبيانات المنصة أو حسابات الطلاب
            التانية.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-surface-2/60 p-4">
          <p className="text-xs leading-relaxed text-muted">
            باستخدامك للمنصة فأنت موافق على الشروط دي وعلى{' '}
            <Link to="/privacy" className="font-bold text-gold-700 underline-offset-2 hover:underline dark:text-gold-300">
              سياسة الخصوصية
            </Link>
            . أي استفسار: تواصل مع إدارة المنصة.
          </p>
        </section>
      </Card>

      <p className="mt-6 text-center text-xs text-muted">
        اقرأ كذلك{' '}
        <Link to="/privacy" className="font-bold text-gold-700 underline-offset-2 hover:underline dark:text-gold-300">
          سياسة الخصوصية
        </Link>
      </p>
    </div>
  );
}
