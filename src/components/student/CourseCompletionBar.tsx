import { Award, CheckCircle2, Sparkles } from 'lucide-react';
import { ProgressBar } from '@/components/ui';
import { cn, formatLectures, formatNumber } from '@/lib/utils';

/**
 * شريط «أنجزت X% من الكورس» + عدّاد المحاضرات المكتملة + رسالة تشجيع.
 * المنطق: completed ÷ عدد محاضرات الكورس (`bundle.lectures.length`)، مش حقل published.
 * يظهر للطالب المشترك فقط (لوحة الطالب + صفحة الكورس) — مش في كتالوج الكورسات العام.
 */
export function CourseCompletionBar({
  completed,
  total,
  className,
  tone = 'navy',
  compact = false,
}: {
  completed: number;
  total: number;
  className?: string;
  tone?: 'navy' | 'gold';
  compact?: boolean;
}) {
  const safeTotal = Math.max(0, total);
  const safeCompleted = Math.min(Math.max(0, completed), safeTotal);
  const percent = safeTotal > 0 ? Math.round((safeCompleted / safeTotal) * 100) : 0;
  const remaining = Math.max(0, safeTotal - safeCompleted);
  const done = safeTotal > 0 && remaining === 0;

  let message = '';
  if (safeTotal === 0) message = 'الكورس لسه من غير محاضرات.';
  else if (done) message = 'مبروك! خلّصت الكورس كله 🎉 كمّل امتحاناتك وراجع محاضراتك في أي وقت.';
  else if (safeCompleted === 0) message = `لسه ما بدأتش — عندك ${formatLectures(safeTotal)} مستنياك. ابدأ من أول محاضرة.`;
  else if (remaining === 1) message = 'فاضل لك محاضرة واحدة بس! 💪 خلّصها وكمل الكورس.';
  else if (remaining <= 3) message = `فاضل لك ${remaining} محاضرات! 💪 قرّبت تخلص الكورس.`;
  else message = `فاضل لك ${remaining} محاضرات — كمّل بنفس الحماس.`;

  const Icon = done ? Award : safeCompleted === 0 ? Sparkles : CheckCircle2;

  return (
    <div
      className={cn(
        'rounded-2xl border p-3.5 sm:p-4',
        done
          ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10'
          : 'border-line bg-surface-2/60',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-extrabold text-fg">
          <Icon className={cn('h-4 w-4 shrink-0', done ? 'text-emerald-600 dark:text-emerald-400' : 'text-gold-600 dark:text-gold-300')} aria-hidden />
          أنجزت {formatNumber(percent)}% من الكورس
        </p>
        <p className="text-xs font-bold text-muted">
          {formatNumber(safeCompleted)} من {formatLectures(safeTotal)} مكتملة
        </p>
      </div>
      <ProgressBar
        value={percent}
        showLabel={false}
        label="نسبة إنجاز الكورس"
        tone={done ? 'gold' : tone}
        className={compact ? 'mt-2.5' : 'mt-3'}
      />
      <p className={cn('mt-2 text-xs leading-relaxed', done ? 'font-semibold text-emerald-800 dark:text-emerald-200' : 'text-muted')}>
        {message}
      </p>
    </div>
  );
}
